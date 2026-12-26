import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AppData, AppSettings, Appointment, DayEntry, DayKey, Medication, Question, Symptom } from '../lib/types'
import * as db from '../lib/db'
import { emptyData } from '../lib/defaults'
import { indexDoseEvents, type Dose, type DoseIndex } from '../lib/medications'

export interface AppDataValue {
  data: AppData
  doseIndex: DoseIndex
  /** Steigt nach Laden oder Löschen aller Daten, damit Eingabefelder neu beginnen. */
  revision: number
  loading: boolean
  loadFailed: boolean
  saveError: boolean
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
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [saveError, setSaveError] = useState(false)

  useEffect(() => {
    db.loadAll()
      .then(setData, () => setLoadFailed(true))
      .finally(() => setLoading(false))
  }, [])

  const run = useCallback(async (write: () => Promise<unknown>) => {
    try {
      await write()
      setData(await db.loadAll())
      requestPersistentStorage()
      return true
    } catch {
      setSaveError(true)
      return false
    }
  }, [])

  const runBulk = useCallback(async (write: () => Promise<unknown>) => {
    const ok = await run(write)
    if (ok) setRevision((r) => r + 1)
    return ok
  }, [run])

  const doseIndex = useMemo(() => indexDoseEvents(data.doseEvents), [data.doseEvents])

  const value = useMemo<AppDataValue>(
    () => ({
      data,
      doseIndex,
      revision,
      loading,
      loadFailed,
      saveError,
      dismissSaveError: () => setSaveError(false),
      updateDay: (date, change) => run(() => db.updateDay(date, change)),
      setDoseGiven: (d, given) =>
        run(() =>
          db.addDoseEvent({
            medicationId: d.medicationId,
            medicationName: d.medicationName,
            dose: d.dose,
            date: d.date,
            time: d.time,
            type: given ? 'given' : 'reverted',
          }),
        ),
      saveSymptom: (s) => run(() => db.putItem('symptoms', s)),
      saveQuestion: (q) => run(() => db.putItem('questions', q)),
      saveMedication: (m) => run(() => db.putItem('medications', m)),
      saveAppointment: (a) => run(() => db.putItem('appointments', a)),
      remove: (store, id) => run(() => db.deleteItem(store, id)),
      saveSettings: (s) =>
        run(async () => {
          for (const [key, v] of Object.entries(s)) await db.setSetting(key, v)
        }),
      replace: (d) => runBulk(() => db.replaceAll(d)),
      merge: (d) => runBulk(() => db.mergeAll(d)),
    }),
    [data, doseIndex, revision, loading, loadFailed, saveError, run, runBulk],
  )

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
}
