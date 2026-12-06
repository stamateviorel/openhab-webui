import { describe, expect, it } from 'vitest'

import {
  changePercent,
  changeSentence,
  deviceTimeSeries,
  drillTarget,
  matchedUse,
  previousRange,
  rankDevices,
  summarize,
  summarySentence,
  tooltipLines,
  bucketFigures
} from './history-insight'
import { periodRange } from './history-period'
import type { EnergyHistory, HistoryBucket } from './history-types'

const t = (key: string, params: Record<string, string | number> = {}) =>
  key +
  '|' +
  Object.entries(params)
    .map(([k, v]) => `${k}=${v}`)
    .join(',')

function day(n: number, home: number | null, extra: Partial<HistoryBucket> = {}): HistoryBucket {
  return {
    start: new Date(2026, 10, n).toISOString(),
    end: new Date(2026, 10, n + 1).toISOString(),
    home: home as number,
    ...extra
  }
}

function history(buckets: HistoryBucket[], totals: EnergyHistory['totals'] = {}): EnergyHistory {
  return { from: '', to: '', interval: 'day', unit: 'kWh', buckets, totals, consumers: [], warnings: [] }
}

describe('changePercent', () => {
  it('rounds to whole percent and tells the direction', () => {
    expect(changePercent(92, 100)).toBe(-8)
    expect(changePercent(112, 100)).toBe(12)
    expect(changePercent(100, 100)).toBe(0)
  })
  it('says nothing without a usable previous figure', () => {
    expect(changePercent(10, 0)).toBeNull()
    expect(changePercent(10, null)).toBeNull()
    expect(changePercent(null, 10)).toBeNull()
  })
})

describe('previousRange', () => {
  it('steps back one period of the same kind', () => {
    const month = periodRange('month', new Date(2026, 0, 15))
    expect(previousRange(month).from).toEqual(new Date(2025, 11, 1))
    expect(previousRange(periodRange('year', new Date(2026, 5, 1))).from).toEqual(new Date(2025, 0, 1))
    expect(previousRange(periodRange('week', new Date(2026, 11, 9)), 1).from).toEqual(new Date(2026, 11, 7 - 7))
  })
})

describe('matchedUse', () => {
  const now = new Date(2026, 10, 4, 12).getTime()
  it('compares only the complete buckets', () => {
    const cur = history([day(1, 10), day(2, 10), day(3, 10), day(4, 99)])
    const prev = history([day(1, 20), day(2, 20), day(3, 20), day(4, 20), day(5, 20)])
    expect(matchedUse(cur, prev, now)).toEqual({ current: 30, previous: 60, buckets: 3, complete: 3 })
  })
  it('gives up when the previous period covers too little', () => {
    const cur = history([day(1, 10), day(2, 10), day(3, 10), day(4, 10)])
    const prev = history([day(1, 20), day(2, null), day(3, null), day(4, null)])
    expect(matchedUse(cur, prev, new Date(2026, 10, 9).getTime())).toBeNull()
  })
})

describe('summary', () => {
  const cur = history([day(1, 10), day(2, 10)], {
    home: 20,
    gridImport: 12,
    solar: 10,
    gridExport: 2,
    cost: 4,
    compensation: 0.5,
    currency: 'EUR'
  })
  const prev = history([day(1, 25), day(2, 15)])
  it('collects the figures and the change', () => {
    const s = summarize(cur, prev, new Date(2026, 10, 3).getTime())
    expect(s).toMatchObject({ kWh: 20, own: 0.4, cost: 3.5, change: -50, battery: false })
  })
  it('has no summary without a home figure', () => {
    expect(summarize(history([]), null)).toBeNull()
  })
  it('writes the sentence', () => {
    const s = summarize(cur)!
    const text = summarySentence(s, { t, locale: 'en', periodLabel: 'November 2026', current: true, kind: 'month' })
    expect(text).toContain('energy.insight.lead.month.now|period=November 2026,kwh=20.0 kWh')
    expect(text).toContain('energy.insight.own|percent=40 %')
    expect(text).toContain('energy.insight.cost|money=')
  })
  it('says earned when the export paid more than the import cost', () => {
    const s = summarize(history([], { home: 5, cost: 1, compensation: 3, currency: 'EUR' }))!
    expect(summarySentence(s, { t, periodLabel: 'x', current: false, kind: 'day' })).toContain('energy.insight.earned')
  })
  it('words the change', () => {
    expect(changeSentence(-8, 'November', t)).toBe('energy.insight.less|percent=8 %,than=November')
    expect(changeSentence(12, '2025', t)).toBe('energy.insight.more|percent=12 %,than=2025')
    expect(changeSentence(0, '2025', t)).toBe('energy.insight.same|than=2025')
  })
})

describe('drillTarget', () => {
  it('zooms a year into months and a month or week into days', () => {
    expect(drillTarget('year', new Date(2026, 2, 1))).toEqual({ kind: 'month', anchor: new Date(2026, 2, 1) })
    expect(drillTarget('month', new Date(2026, 2, 9))).toEqual({ kind: 'day', anchor: new Date(2026, 2, 9) })
    expect(drillTarget('week', new Date(2026, 2, 9, 5))).toEqual({ kind: 'day', anchor: new Date(2026, 2, 9) })
  })
  it('goes no deeper than a day', () => {
    expect(drillTarget('day', new Date(2026, 2, 9, 5))).toBeNull()
  })
})

describe('rankDevices', () => {
  const h = history([], { home: 100, gridImport: 50, cost: 15, consumers: { a: 10, b: 38, c: 2, d: 0 } })
  h.consumers = [
    { id: 'a', label: 'Boiler' },
    { id: 'b', label: 'Heat pump' }
  ]
  const labels = { untracked: 'Everything else', others: 'Other devices' }
  it('ranks by energy with share and an estimated cost, the untracked rest last', () => {
    const rows = rankDevices(h, labels)
    expect(rows.map((r) => r.id)).toEqual(['b', 'a', 'c', '__untracked'])
    expect(rows[0]).toMatchObject({ label: 'Heat pump', kWh: 38, share: 0.38 })
    expect(rows[0].cost).toBeCloseTo(11.4)
    expect(rows[3]).toMatchObject({ kWh: 50, untracked: true })
  })
  it('folds the small ones into other devices', () => {
    const rows = rankDevices(h, labels, 1)
    expect(rows.map((r) => r.id)).toEqual(['b', '__others', '__untracked'])
    expect(rows[1].kWh).toBe(12)
  })
  it('has no cost without prices', () => {
    const rows = rankDevices(history([], { home: 10, consumers: { a: 5 } }), labels)
    expect(rows[0].cost).toBeNull()
  })
})

describe('deviceTimeSeries', () => {
  it('gives each ranked row a value per bucket, the rest of the home as untracked', () => {
    const h = history([day(1, 10, { consumers: { a: 3, b: 2 } }), day(2, 8, { consumers: { a: 1, b: 1 } })])
    const rank = [
      { id: 'a', label: 'A', kWh: 4, share: null, cost: null },
      { id: '__untracked', label: 'Rest', kWh: 12, share: null, cost: null, untracked: true }
    ]
    const series = deviceTimeSeries(h, rank)
    expect(series.values.a).toEqual([3, 1])
    expect(series.values.__untracked).toEqual([5, 6])
  })
})

describe('tooltip', () => {
  it('reads like a sentence', () => {
    const f = bucketFigures({ gridImport: 9.1, solar: 5.1, home: 14.2, cost: 2.73, compensation: 0 })
    const lines = tooltipLines(f, 'EUR', 'en', t)
    expect(lines[0]).toContain('energy.insight.tip.used|kwh=14.2 kWh')
    expect(lines[0]).toContain('energy.insight.tip.solar|kwh=5.10')
    expect(lines[0]).toContain('energy.insight.tip.grid|kwh=9.10')
    expect(lines[0]).toContain('€2.73')
  })
  it('adds the sold energy and the period before', () => {
    const f = bucketFigures({ gridExport: 1, solar: 4, home: 3 })
    const lines = tooltipLines(f, null, 'en', t, { label: 'Last month', used: 2, cost: null })
    expect(lines[1]).toContain('energy.insight.tip.sold')
    expect(lines[2]).toBe('Last month: 2.00 kWh (+50 %)')
  })
  it('says so when the bucket has no figures', () => {
    expect(tooltipLines(bucketFigures({}), null, 'en', t)[0]).toBe('energy.insight.noData|')
  })
})
