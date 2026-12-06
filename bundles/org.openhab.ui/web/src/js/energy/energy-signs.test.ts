import { describe, it, expect } from 'vitest'
import { expectedSign, invertFor, MIN_SIGN_WATTS, suggestedAnswer } from './energy-signs'

describe('energy sign check', () => {
  it('expects the site convention for what the person sees', () => {
    expect(expectedSign('export')).toBe(1)
    expect(expectedSign('import')).toBe(-1)
    expect(expectedSign('producing')).toBe(1)
    expect(expectedSign('charging')).toBe(1)
    expect(expectedSign('discharging')).toBe(-1)
    expect(expectedSign('idle')).toBe(0)
  })

  it('keeps the sign when the reading already follows the convention', () => {
    expect(invertFor('import', -1800)).toEqual({ invert: false })
    expect(invertFor('export', 900)).toEqual({ invert: false })
    expect(invertFor('producing', 3000)).toEqual({ invert: false })
    expect(invertFor('charging', 500)).toEqual({ invert: false })
  })

  it('inverts when the reading has the other sign', () => {
    expect(invertFor('import', 1800)).toEqual({ invert: true })
    expect(invertFor('export', -900)).toEqual({ invert: true })
    expect(invertFor('producing', -3000)).toEqual({ invert: true })
    expect(invertFor('discharging', 700)).toEqual({ invert: true })
  })

  it('refuses to guess from a missing, tiny or directionless reading', () => {
    expect(invertFor('import', null)).toEqual({ invert: null, reason: 'no-reading' })
    expect(invertFor('import', MIN_SIGN_WATTS - 1)).toEqual({ invert: null, reason: 'too-small' })
    expect(invertFor('idle', 1000)).toEqual({ invert: null, reason: 'no-direction' })
    expect(invertFor(null, 1000)).toEqual({ invert: null, reason: 'no-direction' })
  })

  it('suggests the answer a reading points to under the sign the Item has now', () => {
    expect(suggestedAnswer('grid', 1500)).toBe('export')
    expect(suggestedAnswer('grid', -1500)).toBe('import')
    expect(suggestedAnswer('grid', 1500, true)).toBe('import')
    expect(suggestedAnswer('battery', -400)).toBe('discharging')
    expect(suggestedAnswer('pv', 3000)).toBe('producing')
    expect(suggestedAnswer('pv', -3000)).toBeNull()
    expect(suggestedAnswer('grid', MIN_SIGN_WATTS - 1)).toBeNull()
    expect(suggestedAnswer('grid', null)).toBeNull()
  })
})
