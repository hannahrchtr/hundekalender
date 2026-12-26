import type { DayKey } from './types'
import { toKey } from './dates'

export const WEEKDAYS = [
  { short: 'Mo', long: 'Montag' },
  { short: 'Di', long: 'Dienstag' },
  { short: 'Mi', long: 'Mittwoch' },
  { short: 'Do', long: 'Donnerstag' },
  { short: 'Fr', long: 'Freitag' },
  { short: 'Sa', long: 'Samstag' },
  { short: 'So', long: 'Sonntag' },
]

/** Monat im Format YYYY-MM. */
export type MonthKey = string

export function monthOf(key: DayKey): MonthKey {
  return key.slice(0, 7)
}

export function isMonthKey(value: unknown): value is MonthKey {
  return typeof value === 'string' && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value)
}

export function addMonths(month: MonthKey, n: number): MonthKey {
  const [y, m] = month.split('-').map(Number)
  return monthOf(toKey(new Date(y, m - 1 + n, 1)))
}

export function formatMonth(month: MonthKey): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })
}

/** Wochen ab Montag. Felder außerhalb des Monats sind null. */
export function monthGrid(month: MonthKey): (DayKey | null)[][] {
  const [y, m] = month.split('-').map(Number)
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7
  const count = new Date(y, m, 0).getDate()
  const cells: (DayKey | null)[] = Array.from({ length: lead }, () => null)
  for (let d = 1; d <= count; d++) cells.push(toKey(new Date(y, m - 1, d)))
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks: (DayKey | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}
