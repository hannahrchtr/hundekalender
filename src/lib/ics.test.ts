import { describe, it, expect } from 'vitest'
import { buildIcs, foldLine } from './ics'
import { appointment, med } from '../testData'

const now = new Date('2026-06-10T10:00:00.000Z')
const build = (p: Partial<Parameters<typeof buildIcs>[0]>) =>
  buildIcs({ appointments: [], medications: [], dogName: '', now, today: '2026-06-10', ...p })
const unfold = (s: string) => s.replace(/\r\n /g, '')
const events = (s: string) => unfold(s).split('BEGIN:VEVENT').slice(1)

describe('buildIcs', () => {
  it('schreibt Termine in Ortszeit mit Alarm nach Vorlauf', () => {
    const ics = build({ appointments: [appointment()] })
    expect(ics).toContain('DTSTART:20260620T103000\r\n')
    expect(ics).toContain('BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Kontrolle\r\nTRIGGER:-PT60M\r\nEND:VALARM')
  })
  it('schreibt ganztägige Termine mit Alarm um 9 Uhr', () => {
    const ics = build({ appointments: [appointment({ time: null, date: '2026-06-30' })] })
    expect(ics).toContain('DTSTART;VALUE=DATE:20260630\r\nDTEND;VALUE=DATE:20260701')
    expect(ics).toContain('TRIGGER:PT9H')
  })
  it('lässt vergangene Termine und beendete Medikamente weg', () => {
    const ics = build({
      appointments: [appointment({ date: '2026-06-09' })],
      medications: [med({ end: '2026-06-09' })],
    })
    expect(events(ics)).toHaveLength(0)
  })
  it('legt je Uhrzeit eine tägliche Serie bis zum Enddatum an', () => {
    const list = events(build({ medications: [med({ end: '2026-06-15' })], dogName: 'Bello' }))
    expect(list).toHaveLength(2)
    expect(list[0]).toContain('DTSTART:20260610T080000')
    expect(list[0]).toContain('RRULE:FREQ=DAILY;UNTIL=20260615T080000')
    expect(list[0]).toContain('SUMMARY:Bello: Testmittel\\, 1 Tablette')
    expect(list[0]).toContain('TRIGGER:PT0S')
    expect(list[1]).toContain('UNTIL=20260615T200000')
  })
  it('lässt Serien ohne Enddatum offen', () => {
    expect(build({ medications: [med()] })).toContain('RRULE:FREQ=DAILY\r\n')
  })
  it('teilt eine Dosisänderung in zwei Serien ohne Überschneidung', () => {
    const list = events(build({
      medications: [med({ plans: [
        { from: '2026-06-01', dose: 'eine', times: ['08:00'] },
        { from: '2026-06-12', dose: 'zwei', times: ['08:00'] },
      ] })],
    }))
    expect(list[0]).toContain('UNTIL=20260611T080000')
    expect(list[1]).toContain('DTSTART:20260612T080000')
    expect(new Set(list.map((e) => /UID:(.*)/.exec(e)![1])).size).toBe(2)
  })
  it('behält die UID bei späteren Exporten und erhöht SEQUENCE', () => {
    const a = build({ medications: [med()] })
    const b = build({ medications: [med()], today: '2026-07-01', now: new Date('2026-07-01T10:00:00Z') })
    const uid = (s: string) => /UID:(.*)/.exec(unfold(s))![1]
    const seq = (s: string) => Number(/SEQUENCE:(\d+)/.exec(s)![1])
    expect(uid(a)).toBe(uid(b))
    expect(seq(b)).toBeGreaterThan(seq(a))
  })
  it('maskiert Sonderzeichen und Zeilenumbrüche', () => {
    const ics = unfold(build({ appointments: [appointment({ title: 'Blut; Herz, \\ Müller', note: 'Zeile 1\nZeile 2' })] }))
    expect(ics).toContain('SUMMARY:Blut\\; Herz\\, \\\\ Müller')
    expect(ics).toContain('DESCRIPTION:Zeile 1\\nZeile 2')
  })
  it('hält jede Zeile bei 75 Oktetten und nutzt nur CRLF', () => {
    const ics = build({ appointments: [appointment({ note: 'Äußerst müde 🐕 '.repeat(20) })] })
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
    expect(unfold(ics)).toContain('Äußerst müde 🐕 '.repeat(20))
  })
})

describe('foldLine', () => {
  it('lässt kurze Zeilen unverändert', () => {
    expect(foldLine('x'.repeat(75))).toBe('x'.repeat(75))
  })
})
