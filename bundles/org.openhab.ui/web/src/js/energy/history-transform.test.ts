import { describe, expect, it } from 'vitest'

import {
  deviceRows,
  distributionFigures,
  formatKwh,
  gaugeFigures,
  netCost,
  solarSeries,
  sourceRows,
  usageParts,
  usageSeries
} from './history-transform'
import type { EnergyHistory } from './history-types'

function history(partial: Partial<EnergyHistory>): EnergyHistory {
  return { from: '', to: '', interval: 'hour', unit: 'kWh', buckets: [], totals: {}, consumers: [], warnings: [], ...partial }
}

describe('usageParts', () => {
  it('covers the home by solar, then battery, then grid', () => {
    const parts = usageParts({ solar: 5, gridExport: 1, batteryCharge: 1, batteryDischarge: 0, gridImport: 0, home: 3 })
    expect(parts).toEqual({ fromSolar: 3, fromBattery: 0, fromGrid: 0, toGrid: -1, toBattery: -1 })
    const night = usageParts({ solar: 0, batteryDischarge: 2, gridImport: 3, home: 5 })
    expect(night.fromBattery).toBe(2)
    expect(night.fromGrid).toBe(3)
  })

  it('falls back to the import and discharge without a home figure', () => {
    expect(usageParts({ gridImport: 2, batteryDischarge: 1, solar: 0 })).toMatchObject({ fromGrid: 2, fromBattery: 1, fromSolar: 0 })
  })
})

describe('usageSeries', () => {
  it('leaves a bucket without figures as a gap', () => {
    const series = usageSeries(
      history({
        buckets: [
          { start: '2026-12-04T00:00:00+01:00', end: '2026-12-04T01:00:00+01:00' },
          { start: '2026-12-04T01:00:00+01:00', end: '2026-12-04T02:00:00+01:00', solar: 1, home: 1 }
        ]
      }),
      'day'
    )
    expect(series.fromSolar).toEqual([null, 1])
    expect(series.any).toBe(true)
  })
})

describe('solarSeries', () => {
  it('sums the forecast slots into the buckets', () => {
    const series = solarSeries(
      history({
        buckets: [
          { start: '2026-12-04T10:00:00+01:00', end: '2026-12-04T11:00:00+01:00', solar: 2 },
          { start: '2026-12-04T11:00:00+01:00', end: '2026-12-04T12:00:00+01:00' }
        ],
        solarForecast: [
          { start: '2026-12-04T10:00:00+01:00', kWh: 1 },
          { start: '2026-12-04T10:30:00+01:00', kWh: 0.5 },
          { start: '2026-12-04T11:00:00+01:00', kWh: 3 }
        ]
      }),
      'day'
    )
    expect(series.production).toEqual([2, null])
    expect(series.forecast).toEqual([1.5, 3])
    expect(series.hasForecast).toBe(true)
  })

  it('applies the learned correction to the forecast line only', () => {
    const series = solarSeries(
      history({
        buckets: [{ start: '2026-12-04T10:00:00+01:00', end: '2026-12-04T11:00:00+01:00', solar: 2 }],
        solarForecast: [{ start: '2026-12-04T10:00:00+01:00', kWh: 4 }]
      }),
      'day',
      undefined,
      0.5
    )
    expect(series.production).toEqual([2])
    expect(series.forecast).toEqual([2])
  })

  it('reports no forecast when there is none', () => {
    expect(solarSeries(history({ buckets: [] }), 'day').hasForecast).toBe(false)
  })
})

describe('tables', () => {
  it('lists only the sources with a figure and nets the cost', () => {
    const rows = sourceRows({ solar: 10, gridImport: 4, cost: 1, compensation: 0.25 })
    expect(rows.map((r) => r.id)).toEqual(['solar', 'gridImport'])
    expect(netCost({ cost: 1, compensation: 0.25 })).toBe(0.75)
    expect(netCost({})).toBeNull()
  })

  it('derives the gauges when the totals do not carry them', () => {
    expect(gaugeFigures({ home: 10, gridImport: 2, solar: 8, gridExport: 4 })).toEqual({ selfSufficiency: 0.8, selfConsumption: 0.5 })
    expect(gaugeFigures({ selfSufficiency: 0.4 }).selfConsumption).toBeNull()
  })

  it('sorts devices, cuts to the top and adds the untracked rest', () => {
    const rows = deviceRows(
      history({
        totals: { home: 10, consumers: { a: 1, b: 3, c: 2 } },
        consumers: [
          { id: 'a', label: 'A' },
          { id: 'b', label: 'B' },
          { id: 'c', label: 'C' }
        ]
      }),
      2,
      'Rest'
    )
    expect(rows.map((r) => r.label)).toEqual(['B', 'C', 'Rest'])
    expect(rows[2].kWh).toBe(4)
  })

  it('has no untracked row without a home load', () => {
    expect(deviceRows(history({ totals: { consumers: { a: 1 } } })).some((r) => r.untracked)).toBe(false)
  })

  it('gives the distribution the flow-diagram signs', () => {
    const figures = distributionFigures(
      history({ totals: { solar: 5, gridImport: 3, gridExport: 1, batteryCharge: 0, batteryDischarge: 2, home: 9 } })
    )
    expect(figures.grid).toBe(-2)
    expect(figures.battery).toBe(-2)
  })
})

describe('formatKwh', () => {
  it('chooses digits by magnitude and shows a dash for unknown', () => {
    expect(formatKwh(1234.5, 'en')).toBe('1,235 kWh')
    expect(formatKwh(12.34, 'en')).toBe('12.3 kWh')
    expect(formatKwh(0.4, 'en')).toBe('0.40 kWh')
    expect(formatKwh(null)).toBe('–')
  })
})
