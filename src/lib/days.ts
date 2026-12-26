import type { AppData, Answer, DayEntry, DayKey } from './types'

export type DayChange = (d: DayEntry) => Partial<Omit<DayEntry, 'date' | 'updatedAt'>>

export const blankDay = (date: DayKey): DayEntry => ({
  date, breathingRate: null, symptomIds: [], answers: {}, note: '', updatedAt: '',
})

export const isEmptyDay = (d: DayEntry) =>
  d.breathingRate === null && d.symptomIds.length === 0 && Object.keys(d.answers).length === 0 && d.note.trim() === ''

/** Füllt nur leere Felder auf; Vorhandenes gewinnt. */
export function fillGaps(local: DayEntry, imported: DayEntry): DayEntry {
  return {
    ...local,
    breathingRate: local.breathingRate ?? imported.breathingRate,
    symptomIds: local.symptomIds.length > 0 ? local.symptomIds : imported.symptomIds,
    answers: { ...imported.answers, ...local.answers },
    note: local.note || imported.note,
  }
}

/** Einzelne Änderungen eines Tages. So überschreiben sich zwei Handys nicht gegenseitig. */
export interface DayOps {
  breathingRate?: number | null
  note?: string
  answers: Record<string, Answer | null> // null = Antwort zurückgenommen
  symptoms: Record<string, boolean>
}

export function diffDay(before: DayEntry, after: DayEntry): DayOps {
  const ops: DayOps = { answers: {}, symptoms: {} }
  if (before.breathingRate !== after.breathingRate) ops.breathingRate = after.breathingRate
  if (before.note !== after.note) ops.note = after.note
  for (const id of new Set([...Object.keys(before.answers), ...Object.keys(after.answers)])) {
    if (before.answers[id] !== after.answers[id]) ops.answers[id] = after.answers[id] ?? null
  }
  for (const id of new Set([...before.symptomIds, ...after.symptomIds])) {
    const on = after.symptomIds.includes(id)
    if (before.symptomIds.includes(id) !== on) ops.symptoms[id] = on
  }
  return ops
}

export const hasOps = (o: DayOps) =>
  o.breathingRate !== undefined || o.note !== undefined || Object.keys(o.answers).length > 0 || Object.keys(o.symptoms).length > 0

/** Spätere Änderungen gewinnen feldweise. */
export function mergeOps(a: DayOps | undefined, b: DayOps): DayOps {
  return a ? { ...a, ...b, answers: { ...a.answers, ...b.answers }, symptoms: { ...a.symptoms, ...b.symptoms } } : b
}

export function applyOps(day: DayEntry, ops: DayOps): DayEntry {
  const answers = { ...day.answers }
  for (const [id, a] of Object.entries(ops.answers)) {
    if (a) answers[id] = a
    else delete answers[id]
  }
  return {
    ...day,
    breathingRate: ops.breathingRate !== undefined ? ops.breathingRate : day.breathingRate,
    note: ops.note ?? day.note,
    answers,
    symptomIds: [
      ...day.symptomIds.filter((id) => ops.symptoms[id] !== false),
      ...Object.keys(ops.symptoms).filter((id) => ops.symptoms[id] && !day.symptomIds.includes(id)),
    ],
  }
}

/** Enthält der Stand eigene Einträge, also mehr als die mitgelieferte Symptom- und Fragenliste? */
export const hasEntries = (d: AppData) =>
  d.days.length + d.medications.length + d.doseEvents.length + d.appointments.length > 0
