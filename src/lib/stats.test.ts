import { describe, it, expect } from 'vitest'
import { countAnswers, countDoses, countSymptom, inRange, rangeFor, reachesWarnValue, summarizeBreathing } from './stats'
import { indexDoseEvents } from './medications'
import { appData, day, doseEvent, med } from '../testData'

describe('summarizeBreathing', () => {
  it('liefert null ohne Messwerte', () => {
    expect(summarizeBreathing([])).toBeNull()
    expect(summarizeBreathing([day('2026-06-01', { note: 'nur Notiz' })])).toBeNull()
  })
  it('rechnet nur mit Tagen, an denen gemessen wurde', () => {
    const s = summarizeBreathing([
      day('2026-06-01', { breathingRate: 20 }),
      day('2026-06-02'),
      day('2026-06-03', { breathingRate: 25 }),
    ])
    expect(s).toEqual({ count: 2, avg: 22.5, min: 20, max: 25 })
  })
})

describe('countAnswers', () => {
  const range = { from: '2026-06-01', to: '2026-06-10' }
  it('zählt "nicht beantwortet" nie als Nein', () => {
    const days = [
      day('2026-06-01', { answers: { husten: 'yes' } }),
      day('2026-06-02', { answers: { husten: 'no' } }),
      day('2026-06-03', { note: 'Frage offen gelassen' }),
      day('2026-06-04', { answers: { andere: 'no' } }),
    ]
    expect(countAnswers('husten', days, range)).toEqual({ yes: 1, no: 1, unanswered: 8 })
  })
  it('zählt ohne jeden Eintrag alles als nicht beantwortet', () => {
    expect(countAnswers('husten', [], range)).toEqual({ yes: 0, no: 0, unanswered: 10 })
  })
})

describe('Zeitraum', () => {
  it('umfasst heute und die Tage davor', () => {
    const range = rangeFor(7, '2026-06-17', appData())
    expect(range).toEqual({ from: '2026-06-11', to: '2026-06-17' })
    const days = [day('2026-06-10'), day('2026-06-11'), day('2026-06-17'), day('2026-06-18')]
    expect(inRange(days, range).map((d) => d.date)).toEqual(['2026-06-11', '2026-06-17'])
  })
  it('beginnt bei "Alle" mit dem ersten Eintrag', () => {
    const data = appData({ days: [day('2026-05-02')], medications: [med({ start: '2026-04-20' })] })
    expect(rangeFor(null, '2026-06-17', data).from).toBe('2026-04-20')
    expect(rangeFor(null, '2026-06-17', appData()).from).toBe('2026-06-17')
  })
})

describe('countSymptom', () => {
  it('zählt Tage mit dem Symptom', () => {
    expect(countSymptom('a', [day('2026-06-01', { symptomIds: ['a', 'b'] }), day('2026-06-02', { symptomIds: ['b'] })])).toBe(1)
  })
})

describe('countDoses', () => {
  it('trennt gegeben und offen und lässt spätere Gaben von heute weg', () => {
    const index = indexDoseEvents([doseEvent({ date: '2026-06-09' })])
    const counts = countDoses(med(), index, { from: '2026-06-09', to: '2026-06-10' }, '2026-06-10', '12:00')
    expect(counts).toEqual({ given: 1, open: 2, double: 0 }) // gestern 20:00 und heute 08:00
  })
})

describe('reachesWarnValue', () => {
  it('warnt ohne eigenen Warnwert nie', () => {
    expect(reachesWarnValue(1, null)).toBe(false)
    expect(reachesWarnValue(999, null)).toBe(false)
  })
  it('warnt ab dem eigenen Wert', () => {
    expect(reachesWarnValue(29, 30)).toBe(false)
    expect(reachesWarnValue(30, 30)).toBe(true)
    expect(reachesWarnValue(null, 30)).toBe(false)
  })
})
