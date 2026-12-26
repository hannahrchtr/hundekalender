import { describe, it, expect } from 'vitest'
import { parsePositiveInt } from './validation'

describe('parsePositiveInt', () => {
  it('nimmt ganze Zahlen ohne Ober- oder Untergrenze an', () => {
    expect(parsePositiveInt('1')).toEqual({ ok: true, value: 1 })
    expect(parsePositiveInt(' 24 ')).toEqual({ ok: true, value: 24 })
    expect(parsePositiveInt('400')).toEqual({ ok: true, value: 400 })
  })
  it('behandelt leer als "keine Angabe"', () => {
    expect(parsePositiveInt('  ')).toEqual({ ok: true, value: null })
  })
  it.each(['0', '-5', '20,5', '20.5', '1e2', '0x10', 'abc'])('lehnt %s ab', (text) => {
    expect(parsePositiveInt(text).ok).toBe(false)
  })
})
