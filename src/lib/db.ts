import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type {
  AppData, AppSettings, Appointment, DayEntry, DayKey, DoseEvent, Medication, Question, Symptom,
} from './types'
import { defaultQuestions, defaultSymptoms } from './defaults'

interface KalenderDB extends DBSchema {
  days: { key: DayKey; value: DayEntry }
  symptoms: { key: string; value: Symptom }
  questions: { key: string; value: Question }
  medications: { key: string; value: Medication }
  doseEvents: { key: string; value: DoseEvent; indexes: { 'by-slot': [string, string, string] } }
  appointments: { key: string; value: Appointment }
  settings: { key: string; value: unknown }
}

const DATA_STORES = ['days', 'symptoms', 'questions', 'medications', 'doseEvents', 'appointments'] as const
const ALL_STORES = [...DATA_STORES, 'settings'] as const

let dbPromise: Promise<IDBPDatabase<KalenderDB>> | null = null

function getDB(): Promise<IDBPDatabase<KalenderDB>> {
  if (!dbPromise) {
    dbPromise = openDB<KalenderDB>('hundekalender', 1, {
      upgrade(db, _old, _new, tx) {
        db.createObjectStore('days', { keyPath: 'date' })
        db.createObjectStore('symptoms', { keyPath: 'id' })
        db.createObjectStore('questions', { keyPath: 'id' })
        db.createObjectStore('medications', { keyPath: 'id' })
        const doses = db.createObjectStore('doseEvents', { keyPath: 'id' })
        doses.createIndex('by-slot', ['medicationId', 'date', 'time'])
        db.createObjectStore('appointments', { keyPath: 'id' })
        db.createObjectStore('settings')
        for (const s of defaultSymptoms()) void tx.objectStore('symptoms').add(s)
        for (const q of defaultQuestions()) void tx.objectStore('questions').add(q)
      },
    })
    // Ein fehlgeschlagenes Öffnen nicht für immer merken.
    dbPromise.catch(() => { dbPromise = null })
  }
  return dbPromise
}

export function newId(): string {
  return crypto.randomUUID()
}

const byOrder = (a: { order: number }, b: { order: number }) => a.order - b.order
const byDateTime = (a: Appointment, b: Appointment) =>
  `${a.date}${a.time ?? ''}`.localeCompare(`${b.date}${b.time ?? ''}`)

export async function loadAll(): Promise<AppData> {
  const db = await getDB()
  const tx = db.transaction(ALL_STORES)
  const [days, symptoms, questions, medications, doseEvents, appointments, dogName, warnValue] = await Promise.all([
    tx.objectStore('days').getAll(),
    tx.objectStore('symptoms').getAll(),
    tx.objectStore('questions').getAll(),
    tx.objectStore('medications').getAll(),
    tx.objectStore('doseEvents').getAll(),
    tx.objectStore('appointments').getAll(),
    tx.objectStore('settings').get('dogName'),
    tx.objectStore('settings').get('warnValue'),
  ])
  return {
    days, // Schlüssel ist das Datum, also schon sortiert
    symptoms: symptoms.sort(byOrder),
    questions: questions.sort(byOrder),
    medications: medications.sort((a, b) => a.name.localeCompare(b.name, 'de')),
    doseEvents: doseEvents.sort((a, b) => a.recordedAt.localeCompare(b.recordedAt)),
    appointments: appointments.sort(byDateTime),
    settings: {
      dogName: typeof dogName === 'string' ? dogName : '',
      warnValue: typeof warnValue === 'number' ? warnValue : null,
    },
  }
}

const isEmptyDay = (d: DayEntry) =>
  d.breathingRate === null && d.symptomIds.length === 0 && Object.keys(d.answers).length === 0 && d.note.trim() === ''

/**
 * Liest und schreibt den Tag in einer Transaktion, damit schnell aufeinander
 * folgende Eingaben sich nicht gegenseitig überschreiben. Ein vollständig
 * geleerter Tag wird entfernt. Gibt den neuen Stand zurück.
 */
export async function updateDay(
  date: DayKey,
  change: (d: DayEntry) => Partial<Omit<DayEntry, 'date' | 'updatedAt'>>,
): Promise<DayEntry | null> {
  const db = await getDB()
  const tx = db.transaction('days', 'readwrite')
  const current: DayEntry = (await tx.store.get(date)) ?? {
    date, breathingRate: null, symptomIds: [], answers: {}, note: '', updatedAt: '',
  }
  const next: DayEntry = { ...current, ...change(current), date, updatedAt: new Date().toISOString() }
  const empty = isEmptyDay(next)
  if (empty) await tx.store.delete(date)
  else await tx.store.put(next)
  await tx.done
  return empty ? null : next
}

type EditableStore = 'symptoms' | 'questions' | 'medications' | 'appointments'

export async function putItem<S extends EditableStore>(store: S, value: KalenderDB[S]['value']): Promise<void> {
  const db = await getDB()
  await db.put(store, value)
}

export async function deleteItem(store: EditableStore, id: string): Promise<void> {
  const db = await getDB()
  await db.delete(store, id)
}

/**
 * Hängt ein Ereignis an das Gaben-Protokoll an. Nutzt nur `add`: vorhandene
 * Einträge werden weder geändert noch gelöscht. Ist der gewünschte Zustand
 * schon erreicht (z. B. Doppeltipp), passiert nichts.
 */
export async function addDoseEvent(e: Omit<DoseEvent, 'id' | 'seq' | 'recordedAt'>): Promise<void> {
  const db = await getDB()
  const tx = db.transaction('doseEvents', 'readwrite')
  const previous = await tx.store.index('by-slot').getAll([e.medicationId, e.date, e.time])
  const last = latestEvent(previous)
  if ((last?.type ?? 'reverted') !== e.type) {
    await tx.store.add({ ...e, id: newId(), seq: (last?.seq ?? 0) + 1, recordedAt: new Date().toISOString() })
  }
  await tx.done
}

export function latestEvent(events: DoseEvent[]): DoseEvent | undefined {
  return events.reduce<DoseEvent | undefined>((best, e) => {
    if (!best) return e
    if (e.seq !== best.seq) return e.seq > best.seq ? e : best
    return e.recordedAt >= best.recordedAt ? e : best
  }, undefined)
}

/** Ersetzt alles in einer Transaktion: entweder vollständig oder gar nicht. */
export async function replaceAll(data: AppData): Promise<void> {
  await writeAtomically(async (tx) => {
    for (const store of DATA_STORES) {
      await tx.objectStore(store).clear()
      for (const item of data[store]) await tx.objectStore(store).add(item as never)
    }
    await writeSettings(tx, data.settings)
  })
}

/**
 * Ergänzt nur, was fehlt. Vorhandene Einträge bleiben unverändert; bei Tagen,
 * die es auf beiden Seiten gibt, werden nur leere Felder aufgefüllt.
 */
export async function mergeAll(data: AppData): Promise<void> {
  await writeAtomically(async (tx) => {
    for (const store of DATA_STORES) {
      if (store === 'days') continue
      const target = tx.objectStore(store)
      for (const item of data[store]) {
        if ((await target.getKey(item.id)) === undefined) await target.add(item as never)
      }
    }
    const days = tx.objectStore('days')
    for (const imported of data.days) {
      const local = await days.get(imported.date)
      await days.put(local ? fillGaps(local, imported) : imported)
    }
    const settings = tx.objectStore('settings')
    await writeSettings(tx, {
      dogName: ((await settings.get('dogName')) as string | undefined) || data.settings.dogName,
      warnValue: ((await settings.get('warnValue')) as number | null | undefined) ?? data.settings.warnValue,
    })
  })
}

function fillGaps(local: DayEntry, imported: DayEntry): DayEntry {
  return {
    ...local,
    breathingRate: local.breathingRate ?? imported.breathingRate,
    symptomIds: local.symptomIds.length > 0 ? local.symptomIds : imported.symptomIds,
    answers: { ...imported.answers, ...local.answers },
    note: local.note || imported.note,
  }
}

async function openWriteTx() {
  return (await getDB()).transaction(ALL_STORES, 'readwrite')
}
type WriteTx = Awaited<ReturnType<typeof openWriteTx>>

async function writeSettings(tx: WriteTx, s: AppSettings): Promise<void> {
  // "theme" gehört zum Gerät und bleibt unangetastet.
  await tx.objectStore('settings').put(s.dogName, 'dogName')
  await tx.objectStore('settings').put(s.warnValue, 'warnValue')
}

async function writeAtomically(work: (tx: WriteTx) => Promise<void>): Promise<void> {
  const tx = await openWriteTx()
  const done = tx.done.then(() => null, (err: unknown) => err ?? new Error('Speichern abgebrochen.'))
  try {
    await work(tx)
  } catch (err) {
    try { tx.abort() } catch { /* schon abgebrochen */ }
    await done
    throw err
  }
  const failure = await done
  if (failure) throw failure
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const db = await getDB()
  const value = (await db.get('settings', key)) as T | undefined
  return value === undefined ? fallback : value
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  const db = await getDB()
  await db.put('settings', value, key)
}
