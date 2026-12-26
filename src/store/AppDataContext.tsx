import { createContext, useCallback, useMemo, useState, type ReactNode } from 'react'
import type { AppData, AppSettings, Appointment, DayEntry, DayKey, Medication, Question, Symptom } from '../lib/types'
import * as db from '../lib/db'
import type { CloudCalendar } from '../lib/cloud'
import { emptyData } from '../lib/defaults'
import { UserError } from '../lib/errors'
import { indexDoseEvents, type Dose, type DoseIndex } from '../lib/medications'
import { useSharedCalendar, type SyncValue } from './useSharedCalendar'

export interface AppDataValue {
  data: AppData
  doseIndex: DoseIndex
  /** Steigt nach Laden oder Löschen aller Daten, damit Eingabefelder neu beginnen. */
  revision: number
  loading: boolean
  loadFailed: boolean
  saveError: string | null
  dismissSaveError: () => void
  /** Alle Schreibvorgänge melden mit `true`, dass gespeichert wurde. */
  updateDay: (date: DayKey, change: (d: DayEntry) => Partial<DayEntry>) => Promise<boolean>
  setDoseGiven: (dose: Dose, given: boolean) => Promise<boolean>
  saveSymptom: (s: Symptom) => Promise<boolean>
  saveQuestion: (q: Question) => Promise<boolean>
  saveMedication: (m: Medication) => Promise<boolean>
  saveAppointment: (a: Appointment) => Promise<boolean>
  remove: (store: 'symptoms' | 'questions' | 'medications' | 'appointments', id: string) => Promise<boolean>
  saveSettings: (s: Partial<AppSettings>) => Promise<boolean>
  replace: (data: AppData) => Promise<boolean>
  merge: (data: AppData) => Promise<boolean>
  /** Vollständiger Stand für ein Backup. */
  exportAll: () => Promise<AppData>
  historyMissing: (from: DayKey | null) => boolean
  loadHistory: (from: DayKey | null) => Promise<boolean>
  sync: SyncValue
}

export const AppDataContext = createContext<AppDataValue | null>(null)

let persistRequested = false
/** Bittet den Browser einmalig, die Daten nicht von selbst zu löschen. */
function requestPersistentStorage() {
  if (persistRequested) return
  persistRequested = true
  void navigator.storage?.persist?.().catch(() => {})
}

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(emptyData)
  const [revision, setRevision] = useState(0)
  const [loadFailed, setLoadFailed] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const { sync, calendar, ready } = useSharedCalendar({
    onData: setData,
    onSwitch: () => setRevision((r) => r + 1),
    onLoadFailed: () => setLoadFailed(true),
    onRejected: setSaveError,
  })
  const loading = !ready && !loadFailed

  /** Schreibt in den gemeinsamen Kalender, sonst auf dieses Handy. */
  const run = useCallback(async (write: (target: CloudCalendar | typeof db) => Promise<unknown>) => {
    const shared = calendar.current
    try {
      await write(shared ?? db)
      if (!shared) {
        const next = await db.loadAll()
        if (!calendar.current) setData(next)
      }
      requestPersistentStorage()
      return true
    } catch (err) {
      setSaveError(err instanceof UserError ? err.message : 'Speichern fehlgeschlagen. Die letzte Änderung ist nicht gesichert.')
      return false
    }
  }, [calendar])

  const runBulk = useCallback(async (write: Parameters<typeof run>[0]) => {
    const ok = await run(write)
    if (ok) setRevision((r) => r + 1)
    return ok
  }, [run])

  const loadHistory = useCallback(async (from: DayKey | null) => calendar.current?.loadSince(from) ?? true, [calendar])

  const doseIndex = useMemo(() => indexDoseEvents(data.doseEvents), [data.doseEvents])

  const value = useMemo<AppDataValue>(
    () => ({
      data,
      doseIndex,
      revision,
      loading,
      loadFailed,
      saveError,
      dismissSaveError: () => setSaveError(null),
      updateDay: (date, change) => run((t) => t.updateDay(date, change)),
      setDoseGiven: (d, given) =>
        run((t) =>
          t.addDoseEvent({
            medicationId: d.medicationId,
            medicationName: d.medicationName,
            dose: d.dose,
            date: d.date,
            time: d.time,
            type: given ? 'given' : 'reverted',
          }),
        ),
      saveSymptom: (s) => run((t) => t.putItem('symptoms', s)),
      saveQuestion: (q) => run((t) => t.putItem('questions', q)),
      saveMedication: (m) => run((t) => t.putItem('medications', m)),
      saveAppointment: (a) => run((t) => t.putItem('appointments', a)),
      remove: (store, id) => run((t) => t.deleteItem(store, id)),
      saveSettings: (s) => run((t) => t.saveSettings(s)),
      replace: (d) =>
        runBulk(async () => {
          // Würde den Kalender aller Handys löschen.
          if (calendar.current) throw new UserError('Das geht nur ohne gemeinsamen Kalender.')
          await db.replaceAll(d)
        }),
      merge: (d) => runBulk((t) => t.mergeAll(d)),
      exportAll: async () => (calendar.current ? db.sortData(await calendar.current.fetch()) : data),
      historyMissing: (from) => calendar.current?.isMissing(from) ?? false,
      loadHistory,
      sync,
    }),
    [data, doseIndex, revision, loading, loadFailed, saveError, run, runBulk, calendar, loadHistory, sync],
  )

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
}
