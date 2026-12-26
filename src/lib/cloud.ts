import {
  FieldPath, collection, deleteDoc, deleteField, doc, getDocFromCache, getDocFromServer, getDocs, getDocsFromCache,
  getDocsFromServer, limit, onSnapshot, query, setDoc, where, writeBatch,
  type DocumentData, type Firestore, type Query, type QuerySnapshot,
} from 'firebase/firestore'
import type { AppData, AppSettings, DayEntry, DayKey, DoseEvent } from './types'
import type { EditableItems, EditableStore } from './db'
import { addDays } from './dates'
import {
  applyOps, blankDay, diffDay, fillGaps, hasOps, isEmptyDay, mergeOps, type DayChange, type DayOps,
} from './days'
import { nextDoseEvent, type DoseInput } from './doseLog'
import { UserError } from './errors'

/** So viele Tage werden live verfolgt. Älteres wird erst bei Bedarf gelesen, das spart Lesezugriffe. */
export const LIVE_DAYS = 90
const FLUSH_MS = 600
const BATCH = 400
const EVERYTHING: DayKey = '0000-01-01'

const LISTS = ['symptoms', 'questions', 'medications', 'appointments'] as const
const DATED = ['days', 'doseEvents'] as const
type Watched = (typeof LISTS)[number] | (typeof DATED)[number] | 'settings'

export type CloudStatus = 'connecting' | 'synced' | 'pending' | 'offline' | 'failed'

export interface CloudState {
  data: AppData
  /** false: Es liegt noch kein Stand vor, auch kein zwischengespeicherter. */
  ready: boolean
  status: CloudStatus
  message: string | null
  /** Änderungen dieses Handys, die der Server noch nicht bestätigt hat. */
  unsynced: boolean
}

interface Options {
  today: DayKey
  recordedBy: () => string
  onChange: (state: CloudState) => void
  /** Eine bereits angezeigte Änderung wurde vom Server abgelehnt. */
  onRejected?: (message: string) => void
  newId?: () => string
}

const clean = <T extends object>(value: T): T =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T

function toDay(date: string, d: DocumentData): DayEntry {
  return {
    date,
    breathingRate: typeof d.breathingRate === 'number' ? d.breathingRate : null,
    note: typeof d.note === 'string' ? d.note : '',
    answers: { ...d.answers },
    symptomIds: Object.keys(d.symptoms ?? {}).filter((id) => d.symptoms[id] === true).sort(),
    updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : '',
  }
}

/**
 * Nur die geänderten Felder. Leere Objekte müssen fehlen: Firestore würde sonst
 * alle vorhandenen Antworten oder Symptome des Tages damit ersetzen.
 */
function toDocument(date: DayKey, ops: DayOps): DocumentData {
  const fields = (o: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(o).map(([id, v]) => [id, v ? v : deleteField()]))
  return {
    date,
    updatedAt: new Date().toISOString(),
    ...(ops.breathingRate !== undefined && { breathingRate: ops.breathingRate }),
    ...(ops.note !== undefined && { note: ops.note }),
    ...(Object.keys(ops.answers).length > 0 && { answers: fields(ops.answers) }),
    ...(Object.keys(ops.symptoms).length > 0 && { symptoms: fields(ops.symptoms) }),
  }
}

export function describeCloudError(err: unknown): string {
  const code = (err as { code?: string })?.code
  if (err instanceof UserError) return err.message
  if (code === 'permission-denied') return 'Dieser Zugang hat keine Berechtigung für den gemeinsamen Kalender.'
  if (code === 'resource-exhausted') return 'Das kostenlose Tageskontingent ist aufgebraucht. Der Abgleich läuft morgen weiter.'
  if (code === 'unavailable') return 'Keine Verbindung zum gemeinsamen Kalender.'
  return 'Der Abgleich ist fehlgeschlagen.'
}

/** Gemeinsamer Kalender. Firestore puffert Änderungen offline und reicht sie nach. */
export class CloudCalendar {
  private readonly liveFrom: DayKey
  private loadedFrom: DayKey
  private days = new Map<DayKey, DayEntry>()
  private doses = new Map<string, DoseEvent>()
  private lists: { [S in EditableStore]: EditableItems[S][] } = { symptoms: [], questions: [], medications: [], appointments: [] }
  private settings: AppSettings = { dogName: '', warnValue: null }

  private buffered = new Map<DayKey, DayOps>()
  private timer: ReturnType<typeof setTimeout> | undefined
  private openWrites = 0
  private meta = new Map<Watched, { fromCache: boolean; pending: boolean }>()
  private unsubscribe: (() => void)[] = []
  private cached = false
  private failure: string | null = null
  private older: Promise<unknown> = Promise.resolve()

  constructor(private readonly db: Firestore, private readonly options: Options) {
    this.liveFrom = addDays(options.today, -LIVE_DAYS)
    this.loadedFrom = this.liveFrom
  }

  // ---- Lesen ---------------------------------------------------------------

  private col(name: string) {
    return collection(this.db, 'kalender', 'haupt', name)
  }
  private settingsDoc() {
    return doc(this.db, 'kalender', 'haupt', 'settings', 'allgemein')
  }
  private live(name: (typeof LISTS)[number] | (typeof DATED)[number]): Query {
    return name === 'days' || name === 'doseEvents'
      ? query(this.col(name), where('date', '>=', this.liveFrom))
      : this.col(name)
  }

  /** Zeigt sofort den zwischengespeicherten Stand und verfolgt danach Änderungen. */
  async start(): Promise<void> {
    await Promise.all([...LISTS, ...DATED].map(async (name) => {
      const snap = await getDocsFromCache(this.live(name)).catch(() => null)
      if (snap) this.take(name, snap)
    }))
    const settings = await getDocFromCache(this.settingsDoc()).catch(() => null)
    if (settings?.exists()) this.takeSettings(settings.data())
    this.cached = this.lists.symptoms.length + this.lists.questions.length > 0
    this.listen()
    this.emit()
  }

  private listen() {
    this.failure = null
    const options = { includeMetadataChanges: true }
    const fail = (err: unknown) => {
      this.failure = describeCloudError(err)
      this.emit()
    }
    const note = (name: Watched, m: { fromCache: boolean; hasPendingWrites: boolean }) => {
      this.meta.set(name, { fromCache: m.fromCache, pending: m.hasPendingWrites })
      this.emit()
    }
    this.unsubscribe = [...LISTS, ...DATED].map((name) => {
      let first = true
      return onSnapshot(this.live(name), options, (snap) => {
        if (first || snap.docChanges().length > 0) this.take(name, snap)
        first = false
        note(name, snap.metadata)
      }, fail)
    })
    this.unsubscribe.push(onSnapshot(this.settingsDoc(), options, (snap) => {
      if (snap.exists()) this.takeSettings(snap.data())
      note('settings', snap.metadata)
    }, fail))
  }

  /** Nach einem Fehler sind die Verbindungen beendet und müssen neu aufgebaut werden. */
  retry() {
    if (!this.failure) return
    this.unsubscribe.forEach((u) => u())
    this.meta.clear()
    this.listen()
    this.emit()
  }

  stop() {
    this.flush()
    this.unsubscribe.forEach((u) => u())
    this.unsubscribe = []
  }

  private take(name: (typeof LISTS)[number] | (typeof DATED)[number], snap: QuerySnapshot, from = this.liveFrom, before?: DayKey) {
    const within = (date: DayKey) => date >= from && (before === undefined || date < before)
    if (name === 'days') {
      for (const date of [...this.days.keys()]) if (within(date)) this.days.delete(date)
      for (const d of snap.docs) this.days.set(d.id, toDay(d.id, d.data()))
    } else if (name === 'doseEvents') {
      for (const e of [...this.doses.values()]) if (within(e.date)) this.doses.delete(e.id)
      for (const d of snap.docs) this.doses.set(d.id, d.data() as DoseEvent)
    } else {
      this.lists[name] = snap.docs.map((d) => d.data()) as never
    }
  }

  private takeSettings(d: DocumentData) {
    this.settings = {
      dogName: typeof d.dogName === 'string' ? d.dogName : '',
      warnValue: typeof d.warnValue === 'number' ? d.warnValue : null,
    }
  }

  data(): AppData {
    const days = new Map(this.days)
    for (const [date, ops] of this.buffered) days.set(date, applyOps(days.get(date) ?? blankDay(date), ops))
    return {
      days: [...days.values()].filter((d) => !isEmptyDay(d)),
      doseEvents: [...this.doses.values()],
      ...this.lists,
      settings: this.settings,
    }
  }

  /** Änderungen, die der Server noch nicht bestätigt hat. */
  get unsynced(): boolean {
    return this.openWrites > 0 || this.buffered.size > 0 || [...this.meta.values()].some((m) => m.pending)
  }

  private emit() {
    const all = [...this.meta.values()]
    const seen = all.length === LISTS.length + DATED.length + 1
    const online = seen && all.every((m) => !m.fromCache)
    const status: CloudStatus = this.failure
      ? 'failed'
      : !seen ? 'connecting' : !online ? 'offline' : this.unsynced ? 'pending' : 'synced'
    this.options.onChange({ data: this.data(), ready: this.cached || online, status, message: this.failure, unsynced: this.unsynced })
  }

  isMissing(from: DayKey | null): boolean {
    return (from ?? EVERYTHING) < this.loadedFrom
  }

  /**
   * Lädt ältere Tage und Gaben nach. Ergibt false, wenn der Server nicht
   * erreichbar war und deshalb Einträge fehlen können.
   */
  loadSince(since: DayKey | null): Promise<boolean> {
    const from = since ?? EVERYTHING
    const run = this.older.then(async () => {
      if (from >= this.loadedFrom) return true
      const before = this.loadedFrom
      let complete = true
      await Promise.all(DATED.map(async (name) => {
        const snap = await getDocs(query(this.col(name), where('date', '>=', from), where('date', '<', before)))
        this.take(name, snap, from, before)
        if (snap.metadata.fromCache) complete = false
      }))
      if (complete) this.loadedFrom = from
      this.emit()
      return complete
    })
    this.older = run.catch(() => {})
    return run
  }

  /** Vollständiger Stand direkt vom Server. Braucht eine Verbindung. */
  private async fetchAll(): Promise<AppData> {
    this.flush()
    for (const name of [...LISTS, ...DATED]) {
      this.take(name, await getDocsFromServer(this.col(name)), EVERYTHING)
    }
    const settings = await getDocFromServer(this.settingsDoc())
    if (settings.exists()) this.takeSettings(settings.data())
    this.loadedFrom = EVERYTHING
    return this.data()
  }

  async fetch(): Promise<AppData> {
    return this.fetchAll().catch((err) => { throw new UserError(describeCloudError(err)) })
  }

  // ---- Schreiben -----------------------------------------------------------
  // Nicht auf den Server warten: Offline würde das Versprechen erst nach dem
  // nächsten Kontakt erfüllt und die Oberfläche bliebe hängen.

  private track(write: Promise<unknown>) {
    this.openWrites += 1
    void write
      .catch((err) => this.options.onRejected?.(`Eine Änderung wurde nicht übernommen. ${describeCloudError(err)}`))
      .finally(() => {
        this.openWrites -= 1
        this.emit()
      })
    this.emit()
  }

  async updateDay(date: DayKey, change: DayChange): Promise<void> {
    const saved = this.days.get(date) ?? blankDay(date)
    const buffered = this.buffered.get(date)
    const current = buffered ? applyOps(saved, buffered) : saved
    const ops = diffDay(current, { ...current, ...change(current) })
    if (!hasOps(ops)) return
    this.buffered.set(date, mergeOps(buffered, ops))
    clearTimeout(this.timer)
    // Beim Tippen nicht jeden Buchstaben einzeln übertragen.
    this.timer = setTimeout(() => this.flush(), FLUSH_MS)
    this.emit()
  }

  /** Überträgt gesammelte Eingaben sofort, z. B. wenn die App in den Hintergrund geht. */
  flush(): void {
    clearTimeout(this.timer)
    const entries = [...this.buffered]
    this.buffered.clear()
    for (const [date, ops] of entries) {
      this.days.set(date, applyOps(this.days.get(date) ?? blankDay(date), ops))
      this.track(setDoc(doc(this.col('days'), date), toDocument(date, ops), { merge: true }))
    }
  }

  async addDoseEvent(input: DoseInput): Promise<void> {
    const slot = [...this.doses.values()].filter(
      (e) => e.medicationId === input.medicationId && e.date === input.date && e.time === input.time,
    )
    const recordedBy = this.options.recordedBy().trim()
    const event = nextDoseEvent(
      slot, recordedBy ? { ...input, recordedBy } : input, (this.options.newId ?? (() => crypto.randomUUID()))(), new Date(),
    )
    if (!event) return
    this.doses.set(event.id, event)
    this.track(setDoc(doc(this.col('doseEvents'), event.id), clean(event)))
  }

  async putItem<S extends EditableStore>(store: S, item: EditableItems[S]): Promise<void> {
    const list = this.lists[store] as EditableItems[S][]
    this.lists[store] = [...list.filter((i) => i.id !== item.id), item] as never
    this.track(setDoc(doc(this.col(store), item.id), clean(item)))
  }

  async deleteItem(store: EditableStore, id: string): Promise<void> {
    if (store !== 'appointments' && (await this.isUsed(store, id))) {
      if (store === 'medications') {
        throw new UserError('Dieses Medikament hat abgehakte Gaben. Trage stattdessen ein Ende ein.')
      }
      // An älteren Tagen benutzt: ausblenden statt löschen.
      const item = this.lists[store].find((i) => i.id === id)
      if (item) await this.putItem(store, { ...item, archived: true } as never)
      return
    }
    this.lists[store] = (this.lists[store] as { id: string }[]).filter((i) => i.id !== id) as never
    this.track(deleteDoc(doc(this.col(store), id)))
  }

  /** Fragt den Server, weil hier nur die letzten Monate geladen sind. */
  private async isUsed(store: 'symptoms' | 'questions' | 'medications', id: string): Promise<boolean> {
    const local = this.data()
    if (store === 'medications' && local.doseEvents.some((e) => e.medicationId === id)) return true
    if (store === 'symptoms' && local.days.some((d) => d.symptomIds.includes(id))) return true
    if (store === 'questions' && local.days.some((d) => d.answers[id])) return true
    const search = {
      medications: () => query(this.col('doseEvents'), where('medicationId', '==', id), limit(1)),
      symptoms: () => query(this.col('days'), where(new FieldPath('symptoms', id), '==', true), limit(1)),
      questions: () => query(this.col('days'), where(new FieldPath('answers', id), 'in', ['yes', 'no']), limit(1)),
    }[store]
    try {
      return !(await getDocsFromServer(search())).empty
    } catch {
      throw new UserError('Löschen geht im gemeinsamen Kalender nur mit Internetverbindung.')
    }
  }

  async saveSettings(s: Partial<AppSettings>): Promise<void> {
    this.settings = { ...this.settings, ...s }
    this.track(setDoc(this.settingsDoc(), s, { merge: true }))
  }

  /** Ergänzt, was im gemeinsamen Kalender fehlt. Vorhandenes bleibt unverändert. */
  async mergeAll(imported: AppData): Promise<void> {
    const remote = await this.fetch()
    const writes: ((batch: ReturnType<typeof writeBatch>) => void)[] = []
    for (const name of [...LISTS, 'doseEvents'] as const) {
      const known = new Set((remote[name] as { id: string }[]).map((i) => i.id))
      for (const item of imported[name]) {
        if (!known.has(item.id)) writes.push((b) => b.set(doc(this.col(name), item.id), clean(item)))
      }
    }
    const remoteDays = new Map(remote.days.map((d) => [d.date, d]))
    for (const day of imported.days) {
      const current = remoteDays.get(day.date) ?? blankDay(day.date)
      const ops = diffDay(current, fillGaps(current, day))
      if (hasOps(ops)) writes.push((b) => b.set(doc(this.col('days'), day.date), toDocument(day.date, ops), { merge: true }))
    }
    const settings: Partial<AppSettings> = {}
    if (!remote.settings.dogName && imported.settings.dogName) settings.dogName = imported.settings.dogName
    if (remote.settings.warnValue === null && imported.settings.warnValue !== null) settings.warnValue = imported.settings.warnValue
    if (Object.keys(settings).length > 0) writes.push((b) => b.set(this.settingsDoc(), settings, { merge: true }))

    try {
      for (let i = 0; i < writes.length; i += BATCH) {
        const batch = writeBatch(this.db)
        writes.slice(i, i + BATCH).forEach((write) => write(batch))
        await batch.commit()
      }
      await this.fetchAll()
    } catch (err) {
      throw new UserError(`Nicht alles konnte übertragen werden. ${describeCloudError(err)} Du kannst es gefahrlos wiederholen.`)
    }
    this.emit()
  }
}

/** Wurde der gemeinsame Kalender noch nie befüllt? */
export const isBlank = (d: AppData) =>
  d.days.length + d.symptoms.length + d.questions.length + d.medications.length + d.doseEvents.length + d.appointments.length === 0

/** Anzahl der eigenen Einträge, die im gemeinsamen Kalender noch fehlen. */
export function countMissing(local: AppData, remote: AppData): number {
  let missing = 0
  for (const name of ['medications', 'doseEvents', 'appointments'] as const) {
    const known = new Set((remote[name] as { id: string }[]).map((i) => i.id))
    missing += (local[name] as { id: string }[]).filter((i) => !known.has(i.id)).length
  }
  const days = new Map(remote.days.map((d) => [d.date, d]))
  for (const day of local.days) {
    const current = days.get(day.date) ?? blankDay(day.date)
    if (hasOps(diffDay(current, fillGaps(current, day)))) missing += 1
  }
  return missing
}
