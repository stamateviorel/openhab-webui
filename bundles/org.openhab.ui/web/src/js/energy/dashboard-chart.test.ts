import { describe, expect, it } from 'vitest'

import { baseChartOption, legendRows, legendTop } from './dashboard-chart'

const NAMES = ['From solar', 'From battery', 'From grid', 'To grid', 'To battery']

describe('legendRows', () => {
  it('keeps one row where the legend fits', () => {
    expect(legendRows(NAMES, 1200)).toBe(1)
  })

  it('wraps on a phone instead of paging', () => {
    expect(legendRows(NAMES, 358)).toBeGreaterThan(1)
    expect(legendRows(NAMES, 358)).toBeLessThanOrEqual(3)
  })

  it('has no rows without names and never loops on a tiny width', () => {
    expect(legendRows([], 300)).toBe(0)
    expect(legendRows(NAMES, 0)).toBe(5)
  })
})

describe('legendTop', () => {
  it('leaves room for every row', () => {
    expect(legendTop(1)).toBe(44)
    expect(legendTop(3)).toBeGreaterThan(legendTop(2))
  })
})

describe('baseChartOption', () => {
  it('uses a plain legend, which wraps', () => {
    expect(baseChartOption().legend.type).toBe('plain')
  })
})
