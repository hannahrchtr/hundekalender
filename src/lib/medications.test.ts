import { describe, it, expect } from 'vitest'
import { changePlan, dosesForDay, indexDoseEvents, normalizeTimes, planSegments } from './medications'
import { doseEvent, med } from '../testData'

const twoPlans = med({
  end: '2026-06-20',
  plans: [
    { from: '2026-06-01', dose: '1 Tablette', times: ['08:00', '20:00'] },
    { from: '2026-06-10', dose: '2 Tabletten', times: ['09:00'] },
  ],
})

describe('planSegments', () => {
  it('begrenzt jeden Plan auf seinen Zeitraum', () => {
    expect(planSegments(twoPlans).map((s) => [s.from, s.to, s.dose])).toEqual([
      ['2026-06-01', '2026-06-09', '1 Tablette'],
      ['2026-06-10', '2026-06-20', '2 Tabletten'],
    ])
  })
  it('lässt das Ende offen, wenn keines eingetragen ist', () => {
    expect(planSegments(med())[0].to).toBeNull()
  })
  it('lässt Pläne weg, die erst nach dem Ende beginnen', () => {
    expect(planSegments({ ...twoPlans, end: '2026-06-05' })).toHaveLength(1)
  })
  it('gilt auch nach Vorverlegen des Starts ab dem ersten Tag', () => {
    expect(planSegments(med({ start: '2026-05-20' }))[0].from).toBe('2026-05-20')
  })
})

describe('dosesForDay', () => {
  const none = indexDoseEvents([])
  it('gilt von Start bis einschließlich Ende', () => {
    const m = med({ end: '2026-06-03' })
    expect(dosesForDay([m], none, '2026-05-31')).toHaveLength(0)
    expect(dosesForDay([m], none, '2026-06-01')).toHaveLength(2)
    expect(dosesForDay([m], none, '2026-06-03')).toHaveLength(2)
    expect(dosesForDay([m], none, '2026-06-04')).toHaveLength(0)
  })
  it('nutzt für frühere Tage weiterhin den alten Plan', () => {
    expect(dosesForDay([twoPlans], none, '2026-06-09').map((d) => d.dose)).toEqual(['1 Tablette', '1 Tablette'])
    expect(dosesForDay([twoPlans], none, '2026-06-10').map((d) => d.time)).toEqual(['09:00'])
  })
  it('zeigt bei abgehakten Gaben Name und Dosis von damals', () => {
    const renamed = med({ name: 'Neuer Name', plans: [{ from: '2026-06-01', dose: 'halbe', times: ['08:00'] }] })
    const [dose] = dosesForDay([renamed], indexDoseEvents([doseEvent()]), '2026-06-10')
    expect(dose).toMatchObject({ given: true, medicationName: 'Testmittel', dose: '1 Tablette' })
  })
  it('behält abgehakte Gaben, die nicht mehr im Plan stehen', () => {
    const doses = dosesForDay([twoPlans], indexDoseEvents([doseEvent({ date: '2026-06-10', time: '08:00' })]), '2026-06-10')
    expect(doses.map((d) => [d.time, d.given])).toEqual([['08:00', true], ['09:00', false]])
  })
  it('richtet sich nach dem letzten Ereignis', () => {
    const events = [
      doseEvent({ id: 'c', seq: 3 }),
      doseEvent({ id: 'a', seq: 1 }),
      doseEvent({ id: 'b', seq: 2, type: 'reverted' }),
    ]
    expect(dosesForDay([med()], indexDoseEvents(events), '2026-06-10')[0].given).toBe(true)
    expect(dosesForDay([med()], indexDoseEvents(events.slice(1)), '2026-06-10')[0].given).toBe(false)
  })
})

describe('changePlan / normalizeTimes', () => {
  it('behält frühere Pläne und ersetzt ab dem Datum', () => {
    const next = { from: '2026-06-05', dose: '3', times: ['07:00'] }
    expect(changePlan(twoPlans.plans, next)).toEqual([twoPlans.plans[0], next])
  })
  it('sortiert Uhrzeiten und entfernt doppelte und leere', () => {
    expect(normalizeTimes(['20:00', '', '08:00', '20:00'])).toEqual(['08:00', '20:00'])
  })
})
