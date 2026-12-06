import { describe, expect, it } from 'vitest'

import { ageText, staleLines } from './energy-stale'
import type { StaleReading } from './energy-types'

const NOW = Date.parse('2026-12-06T20:00:00Z')

function reading(extra: Partial<StaleReading>): StaleReading {
  return { item: 'Battery_load', participantId: 'battery', role: 'BATTERY', neverUpdated: false, noValue: false, ...extra }
}

describe('ageText', () => {
  it('writes hours and minutes', () => {
    expect(ageText(66 * 60)).toBe('1 h 6 min')
    expect(ageText(3600)).toBe('1 h')
    expect(ageText(26 * 3600)).toBe('1 d 2 h')
  })

  it('keeps the seconds while it is short', () => {
    expect(ageText(90)).toBe('1 min 30 s')
    expect(ageText(30)).toBe('30 s')
    expect(ageText(0)).toBe('0 s')
  })
})

describe('staleLines', () => {
  it('names a reading that has not changed for too long', () => {
    const lines = staleLines([reading({ label: 'Battery', lastUpdate: '2026-12-06T18:54:00Z', allowedAgeSeconds: 3600 })], NOW)
    expect(lines).toEqual([{ item: 'Battery_load', name: 'Battery', phase: undefined, kind: 'old', age: '1 h 6 min', allowed: '1 h' }])
  })

  it('names a reading that never got a value', () => {
    const [line] = staleLines([reading({ neverUpdated: true, noValue: true })], NOW)
    expect(line.kind).toBe('never')
    expect(line.age).toBe('')
    expect(line.allowed).toBe('')
  })

  it('tells a reading without a usable value from an old one', () => {
    const [line] = staleLines([reading({ noValue: true, lastUpdate: '2026-12-06T19:50:00Z' })], NOW)
    expect(line.kind).toBe('noValue')
    expect(line.age).toBe('10 min')
  })

  it('lists every reading and keeps their order', () => {
    const lines = staleLines(
      [
        reading({ item: 'Grid_L2', participantId: 'grid', role: 'GRID_PHASE', phase: 2, lastUpdate: '2026-12-06T19:55:00Z' }),
        reading({ item: 'Pv_power', participantId: 'pv', role: 'PV', lastUpdate: '2026-12-06T10:00:00Z' })
      ],
      NOW
    )
    expect(lines.map((line) => line.item)).toEqual(['Grid_L2', 'Pv_power'])
    expect(lines[0].phase).toBe(2)
  })

  it('falls back to the participant name, then to the Item name', () => {
    const lines = staleLines([reading({}), reading({ participantId: 'unknown', item: 'Other' })], NOW, { battery: 'Home battery' })
    expect(lines.map((line) => line.name)).toEqual(['Home battery', 'Other'])
  })

  it('is empty without readings', () => {
    expect(staleLines(undefined, NOW)).toEqual([])
    expect(staleLines([], NOW)).toEqual([])
  })
})
