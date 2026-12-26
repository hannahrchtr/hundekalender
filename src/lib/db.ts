import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type {
  AppData, AppSettings, Appointment, DayEntry, DayKey, DoseEvent, Medication, Question, Symptom,
} from './types'
import { blankDay, fillGaps, isEmptyDay, type DayChange } from './days'
import { defaultQuestions, defaultSymptoms } from './defaults'
import { nextDoseEvent, type DoseInput } from './doseLog'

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

/** Einheitliche Reihenfolge, egal ob die Daten vom Handy oder aus dem gemeinsamen Kalender kommen. */
export function sortData(d: AppData): AppData {
  return {
    ...d,
    days: [...d.days].sort((a, b) => a.date.localeCompare(b.date)),
    symptoms: [...d.symptoms].sort(byOrder),
    questions: [...d.questions].sort(byOrder),
    medications: [...d.medications].sort((a, b) => a.name.localeCompare(b.name, 'de')),
    doseEvents: [...d.doseEvents].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt)),
    appointments: [...d.appointments].sort(byDateTime),
  }
}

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
  return sortData({
    days, symptoms, questions, medications, doseEvents, appointments,
    settings: {
      dogName: typeof dogName === 'string' ? dogName : '',
      warnValue: typeof warnValue === 'number' ? warnValue : null,
    },
  })
}

/**
 * Liest und schreibt den Tag in einer Transaktion, damit schnell aufeinander
 * folgende Eingaben sich nicht gegenseitig überschreiben. Ein vollständig
 * geleerter Tag wird entfernt. Gibt den neuen Stand zurück.
 */
export async function updateDay(date: DayKey, change: DayChange): Promise<DayEntry | null> {
  const db = await getDB()
  const tx = db.transaction('days', 'readwrite')
  const current = (await tx.store.get(date)) ?? blankDay(date)
  const next: DayEntry = { ...current, ...change(current), date, updatedAt: new Date().toISOString() }
  const empty = isEmptyDay(next)
  if (empty) await tx.store.delete(date)
  else await tx.store.put(next)
  await tx.done
  return empty ? null : next
}

export type EditableStore = 'symptoms' | 'questions' | 'medications' | 'appointments'

export interface EditableItems {
  symptoms: Symptom
  questions: Question
  medications: Medication
  appointments: Appointment
}

export async function putItem<S extends EditableStore>(store: S, value: EditableItems[S]): Promise<void> {
  const db = await getDB()
  await db.put(store, value as never)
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
export async function addDoseEvent(e: DoseInput): Promise<void> {
  const db = await getDB()
  const tx = db.transaction('doseEvents', 'readwrite')
  const previous = await tx.store.index('by-slot').getAll([e.medicationId, e.date, e.time])
  const next = nextDoseEvent(previous, e, newId(), new Date())
  if (next) await tx.store.add(next)
  await tx.done
}

export async function saveSettings(s: Partial<AppSettings>): Promise<void> {
  for (const [key, value] of Object.entries(s)) await setSetting(key, value)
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
