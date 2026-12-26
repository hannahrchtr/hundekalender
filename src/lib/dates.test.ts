import { describe, it, expect } from 'vitest'
import { addDays, daysInRange, isDayKey, isTime, toKey } from './dates'
import { addMonths, isMonthKey, monthGrid } from './calendar'

describe('dates', () => {
  it('nimmt den lokalen Tag, auch kurz nach Mitternacht', () => {
    expect(toKey(new Date(2026, 5, 17, 0, 30))).toBe('2026-06-17')
    expect(toKey(new Date(2026, 5, 17, 23, 59))).toBe('2026-06-17')
  })
  it('zählt über Monats-, Jahres- und Schaltjahresgrenzen', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
  it('verliert und verdoppelt bei der Zeitumstellung keinen Tag', () => {
    expect(daysInRange('2026-03-28', '2026-03-31')).toEqual(['2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31'])
    expect(daysInRange('2026-10-24', '2026-10-26')).toEqual(['2026-10-24', '2026-10-25', '2026-10-26'])
  })
  it('erkennt ungültige Tage und Uhrzeiten', () => {
    expect(isDayKey('2026-02-29')).toBe(false)
    expect(isDayKey('2028-02-29')).toBe(true)
    expect(isDayKey('17.06.2026')).toBe(false)
    expect(isTime('24:00')).toBe(false)
    expect(isTime('08:05')).toBe(true)
  })
})

describe('monthGrid', () => {
  it('beginnt die Woche am Montag', () => {
    const weeks = monthGrid('2026-12') // 1.12.2026 ist ein Dienstag
    expect(weeks[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'])
    expect(weeks.every((w) => w.length === 7)).toBe(true)
  })
  it('enthält jeden Tag genau einmal, auch im Schaltjahr und bei Zeitumstellung', () => {
    expect(monthGrid('2028-02').flat().filter(Boolean)).toHaveLength(29)
    expect(monthGrid('2027-02')).toHaveLength(4) // beginnt am Montag, 28 Tage
    expect(monthGrid('2026-03').flat().filter(Boolean)).toHaveLength(31)
  })
  it('blättert über den Jahreswechsel', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(isMonthKey('2026-13')).toBe(false)
  })
})
