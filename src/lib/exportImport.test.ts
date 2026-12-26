import { describe, it, expect } from 'vitest'
import { parseBackup, serialize } from './exportImport'
import { appData, appointment, day, doseEvent, med } from '../testData'

const full = appData({
  days: [day('2026-06-10', { breathingRate: 22, symptomIds: ['standard-1'], answers: { husten: 'no' }, note: 'gut' })],
  medications: [med()],
  doseEvents: [doseEvent()],
  appointments: [appointment(), appointment({ id: 't2', time: null })],
  settings: { dogName: 'Bello', warnValue: 30 },
})
const file = (data: unknown, extra = {}) => JSON.stringify({ app: 'hundekalender', version: 1, exportedAt: 'x', data, ...extra })

describe('Backup', () => {
  it('kommt vollständig wieder zurück', () => {
    expect(parseBackup(serialize(full, '2026-06-17T09:00:00.000Z'))).toEqual(full)
  })
  it('meldet unlesbare und fremde Dateien', () => {
    expect(() => parseBackup('{kaputt')).toThrow(/JSON/)
    expect(() => parseBackup('null')).toThrow(/kein Backup/)
    expect(() => parseBackup(JSON.stringify({ app: 'andere' }))).toThrow(/kein Backup/)
  })
  it('lehnt alte bplog-Backups mit klarer Meldung ab', () => {
    expect(() => parseBackup(JSON.stringify({ app: 'bplog', version: 1, readings: [] }))).toThrow(/bplog/)
  })
  it('lehnt unbekannte Versionen ab', () => {
    expect(() => parseBackup(file(full, { version: 2 }))).toThrow(/Version/)
  })
  it.each([
    ['ungültige Antwort', { ...full, days: [day('2026-06-10', { answers: { husten: 'vielleicht' as 'yes' } })] }],
    ['ungültiges Datum', { ...full, days: [day('2026-02-30')] }],
    ['Atemfrequenz 0', { ...full, days: [day('2026-06-10', { breathingRate: 0 })] }],
    ['Medikament ohne Uhrzeit', { ...full, medications: [med({ plans: [{ from: '2026-06-01', dose: '1', times: [] }] })] }],
    ['Gabe ohne Zeitstempel', { ...full, doseEvents: [doseEvent({ recordedAt: '' })] }],
    ['fehlende Liste', { ...full, appointments: undefined }],
    ['doppelte Tage', { ...full, days: [day('2026-06-10'), day('2026-06-10')] }],
    ['fehlende Einstellungen', { ...full, settings: undefined }],
  ])('lehnt ab: %s', (_name, data) => {
    expect(() => parseBackup(file(data))).toThrow(/Backup/)
  })
})
