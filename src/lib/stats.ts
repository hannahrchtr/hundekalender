import type { AppData, DayEntry, DayKey, Medication } from './types'
import { addDays, daysInRange, minKey } from './dates'
import { dosesForDay, type DoseIndex } from './medications'

export interface BreathingSummary {
  count: number
  avg: number // auf eine Nachkommastelle gerundet
  min: number
  max: number
}

export function summarizeBreathing(days: DayEntry[]): BreathingSummary | null {
  const values = days.flatMap((d) => (d.breathingRate === null ? [] : [d.breathingRate]))
  if (values.length === 0) return null
  const sum = values.reduce((a, b) => a + b, 0)
  return {
    count: values.length,
    avg: Math.round((sum / values.length) * 10) / 10,
    min: Math.min(...values),
    max: Math.max(...values),
  }
}

export interface Range {
  from: DayKey
  to: DayKey
}

/** Die letzten `days` Kalendertage einschließlich heute; null = ab dem ersten Eintrag. */
export function rangeFor(days: number | null, today: DayKey, data: AppData): Range {
  if (days !== null) return { from: addDays(today, 1 - days), to: today }
  const candidates = [
    today,
    ...data.days.map((d) => d.date),
    ...data.doseEvents.map((e) => e.date),
    ...data.medications.map((m) => m.start),
  ]
  return { from: candidates.reduce(minKey), to: today }
}

export function inRange<T extends { date: DayKey }>(items: T[], range: Range): T[] {
  return items.filter((i) => i.date >= range.from && i.date <= range.to)
}

export interface AnswerCounts {
  yes: number
  no: number
  unanswered: number
}

/**
 * Zählt über alle Kalendertage des Zeitraums. Tage ohne Antwort, auch solche
 * ganz ohne Eintrag, landen in `unanswered` und nie bei `no`.
 */
export function countAnswers(questionId: string, days: DayEntry[], range: Range): AnswerCounts {
  const answers = inRange(days, range).map((d) => d.answers[questionId])
  const yes = answers.filter((a) => a === 'yes').length
  const no = answers.filter((a) => a === 'no').length
  return { yes, no, unanswered: daysInRange(range.from, range.to).length - yes - no }
}

export function countSymptom(symptomId: string, days: DayEntry[]): number {
  return days.filter((d) => d.symptomIds.includes(symptomId)).length
}

export interface DoseCounts {
  given: number
  open: number
  double: number // zweimal abgehakt
}

/** Gaben im Zeitraum. Heute zählen als offen nur Gaben, deren Uhrzeit schon erreicht ist. */
export function countDoses(med: Medication, index: DoseIndex, range: Range, today: DayKey, time: string): DoseCounts {
  const counts: DoseCounts = { given: 0, open: 0, double: 0 }
  for (const date of daysInRange(range.from, minKey(range.to, today))) {
    for (const dose of dosesForDay([med], index, date)) {
      if (dose.medicationId !== med.id) continue
      if (dose.records.length > 1) counts.double += 1
      if (dose.given) counts.given += 1
      else if (date < today || dose.time <= time) counts.open += 1
    }
  }
  return counts
}

/** Ohne eigenen Warnwert gibt es nie eine Warnung. */
export function reachesWarnValue(rate: number | null, warnValue: number | null): boolean {
  return rate !== null && warnValue !== null && rate >= warnValue
}
