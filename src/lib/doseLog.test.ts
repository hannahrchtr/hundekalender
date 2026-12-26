import { describe, it, expect } from 'vitest'
import { activeDoses, nextDoseEvent } from './doseLog'
import { applyOps, diffDay, fillGaps, hasOps, mergeOps } from './days'
import { day, doseEvent } from '../testData'
import type { DoseEvent } from './types'

const now = new Date('2026-06-10T08:00:00Z')
const input = (type: DoseEvent['type']) => {
  const { medicationId, medicationName, dose, date, time } = doseEvent()
  return { medicationId, medicationName, dose, date, time, type }
}

describe('Gaben-Protokoll', () => {
  it('erkennt zwei Handys, die unabhängig voneinander abhaken', () => {
    const a = nextDoseEvent([], input('given'), 'a', now)!
    const b = nextDoseEvent([], input('given'), 'b', now)!
    expect(activeDoses([a, b])).toHaveLength(2)
  })
  it('lässt eine unbekannte zweite Gabe bestehen, wenn nur die eigene zurückgenommen wird', () => {
    const a = nextDoseEvent([], input('given'), 'a', now)!
    const undo = nextDoseEvent([a], input('reverted'), 'r', now)!
    const b = nextDoseEvent([], input('given'), 'b', now)!
    expect(undo.cancels).toEqual(['a'])
    expect(activeDoses([a, undo, b]).map((e) => e.id)).toEqual(['b'])
  })
  it('klärt eine doppelte Gabe durch Entfernen und neues Setzen', () => {
    const log = [doseEvent({ id: 'a' }), doseEvent({ id: 'b' })]
    log.push(nextDoseEvent(log, input('reverted'), 'r', now)!)
    expect(activeDoses(log)).toHaveLength(0)
    log.push(nextDoseEvent(log, input('given'), 'c', now)!)
    expect(activeDoses(log).map((e) => e.id)).toEqual(['c'])
  })
  it('schreibt nichts, wenn der Zustand schon besteht', () => {
    expect(nextDoseEvent([doseEvent()], input('given'), 'x', now)).toBeNull()
    expect(nextDoseEvent([], input('reverted'), 'x', now)).toBeNull()
  })
})

describe('Tagesänderungen', () => {
  const before = day('2026-06-10', { breathingRate: 20, symptomIds: ['a', 'b'], answers: { husten: 'yes', x: 'no' }, note: 'n' })
  const after = { ...before, breathingRate: null, symptomIds: ['b', 'c'], answers: { husten: 'no' as const } }
  it('enthalten nur geänderte Felder und ergeben angewendet den neuen Stand', () => {
    const ops = diffDay(before, after)
    expect(ops).toEqual({ breathingRate: null, answers: { husten: 'no', x: null }, symptoms: { a: false, c: true } })
    expect(applyOps(before, ops)).toEqual(after)
    expect(hasOps(diffDay(before, before))).toBe(false)
  })
  it('von zwei Handys ergänzen sich', () => {
    const one = diffDay(before, { ...before, breathingRate: 25 })
    const two = diffDay(before, { ...before, note: 'neu' })
    expect(applyOps(applyOps(before, one), two)).toMatchObject({ breathingRate: 25, note: 'neu', answers: before.answers })
    expect(applyOps(before, mergeOps(one, two))).toMatchObject({ breathingRate: 25, note: 'neu' })
  })
  it('füllen beim Ergänzen nur Lücken', () => {
    expect(fillGaps(day('2026-06-10', { note: 'da' }), before)).toMatchObject({ breathingRate: 20, note: 'da' })
  })
})
