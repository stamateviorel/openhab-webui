import { describe, expect, it } from 'vitest'

import { refreshDelay, sameHistory, shouldReplace } from './history-refresh'
import type { EnergyHistory } from './history-types'

function history(extra: Partial<EnergyHistory> = {}): EnergyHistory {
  return {
    from: 'a',
    to: 'b',
    interval: 'hour',
    unit: 'kWh',
    buckets: [{ start: 's', end: 'e', solar: 1, home: 2 }],
    totals: { solar: 1 },
    consumers: [],
    warnings: [],
    ...extra
  }
}

describe('refresh cadence', () => {
  it('follows the length of the period', () => {
    expect(refreshDelay('day', false)).toBe(60000)
    expect(refreshDelay('week', false)).toBe(300000)
    expect(refreshDelay('month', false)).toBe(900000)
    expect(refreshDelay('year', false)).toBe(900000)
  })
  it('asks every 30 s while the server is still building the period', () => {
    for (const kind of ['day', 'week', 'month', 'year'] as const) expect(refreshDelay(kind, true)).toBe(30000)
  })
})

describe('same history', () => {
  it('is the same for equal buckets and totals, whatever the object', () => {
    expect(sameHistory(history(), history())).toBe(true)
  })
  it('differs when a figure moves', () => {
    expect(sameHistory(history(), history({ totals: { solar: 1.5 } }))).toBe(false)
    expect(sameHistory(history(), history({ buckets: [{ start: 's', end: 'e', solar: 1, home: 3 }] }))).toBe(false)
  })
  it('differs when the answer turns complete', () => {
    expect(sameHistory(history({ incomplete: true }), history({ incomplete: false }))).toBe(false)
  })
  it('treats nothing as different from something', () => {
    expect(sameHistory(null, history())).toBe(false)
    expect(sameHistory(null, null)).toBe(true)
  })
})

describe('what replaces the picture', () => {
  it('ignores an identical answer', () => {
    expect(shouldReplace(history(), { data: history(), error: null }, true)).toBe(false)
  })
  it('takes a changed answer', () => {
    expect(shouldReplace(history(), { data: history({ totals: { solar: 2 } }), error: null }, true)).toBe(true)
  })
  it('keeps the picture when a background read fails, but shows a failure on a first load', () => {
    expect(shouldReplace(history(), { data: null, error: 'failed' }, true)).toBe(false)
    expect(shouldReplace(history(), { data: null, error: 'failed' }, false)).toBe(true)
    expect(shouldReplace(null, { data: null, error: 'failed' }, true)).toBe(true)
  })
})
