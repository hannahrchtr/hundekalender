import type { DayKey } from './types'

// Alle Kalendertage sind lokale Tage im Format YYYY-MM-DD. Bewusst nie über
// toISOString() bilden: das rechnet in UTC und verschiebt Einträge kurz nach
// Mitternacht auf den Vortag.

const pad = (n: number) => String(n).padStart(2, '0')

export function toKey(d: Date): DayKey {
  return `${String(d.getFullYear()).padStart(4, '0')}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function fromKey(key: DayKey): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function isDayKey(value: unknown): value is DayKey {
  return typeof value === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) && toKey(fromKey(value)) === value
}

export function isTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

export function toTime(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function addDays(key: DayKey, n: number): DayKey {
  const d = fromKey(key)
  // Rechnet über das Datum statt über 24 Stunden, damit die Zeitumstellung
  // keinen Tag überspringt oder verdoppelt.
  return toKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n))
}

/** Alle Tage von `from` bis einschließlich `to`. */
export function daysInRange(from: DayKey, to: DayKey): DayKey[] {
  const out: DayKey[] = []
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k)
  return out
}

export function minKey(a: DayKey, b: DayKey): DayKey {
  return a < b ? a : b
}

export function maxKey(a: DayKey, b: DayKey): DayKey {
  return a > b ? a : b
}

export function formatDay(key: DayKey): string {
  return fromKey(key).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function formatDayLong(key: DayKey): string {
  return fromKey(key).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('de-DE', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}
