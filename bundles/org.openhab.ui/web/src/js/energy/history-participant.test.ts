import { describe, expect, it } from 'vitest'

import { targetOfDevice, targetOfNode, targetOfSource, participantOf } from './dashboard-detail'
import { canInspect, deviceKey, participantChart, participantSummary } from './history-participant'
import type { EnergyHistory } from './history-types'

function history(partial: Partial<EnergyHistory>): EnergyHistory {
  return { from: '', to: '', interval: 'hour', unit: 'kWh', buckets: [], totals: {}, consumers: [], warnings: [], ...partial }
}

const day = history({
  buckets: [
    {
      start: '2026-12-04T00:00:00+01:00',
      end: '2026-12-04T01:00:00+01:00',
      gridImport: 2,
      gridExport: 0,
      solar: 0,
      batteryCharge: 0,
      batteryDischarge: 1,
      home: 3,
      consumers: { car: 1.5 }
    },
    { start: '2026-12-04T01:00:00+01:00', end: '2026-12-04T02:00:00+01:00' },
    {
      start: '2026-12-04T02:00:00+01:00',
      end: '2026-12-04T03:00:00+01:00',
      gridImport: 0,
      gridExport: 1.5,
      solar: 4,
      batteryCharge: 1,
      batteryDischarge: 0,
      home: 1.5,
      consumers: { car: 0.5 }
    }
  ],
  totals: {
    gridImport: 2,
    gridExport: 1.5,
    solar: 4,
    batteryCharge: 1,
    batteryDischarge: 1,
    home: 4.5,
    cost: 0.6,
    compensation: 0.15,
    currency: 'EUR',
    consumers: { car: 2 }
  },
  consumers: [{ id: 'car', label: 'Car 1', itemName: 'Car1_Power' }],
  solarForecast: [{ start: '2026-12-04T02:00:00+01:00', kWh: 3.5 }]
})

describe('participantChart', () => {
  it('draws solar up with its forecast and leaves an empty bucket as a gap', () => {
    const chart = participantChart(day, { kind: 'solar' }, 'day', 'en')
    expect(chart.series).toHaveLength(1)
    expect(chart.series[0].values).toEqual([0, null, 4])
    expect(chart.forecast).toEqual([0, 0, 3.5])
    expect(chart.labels).toHaveLength(3)
  })

  it('draws grid bought up and sold down', () => {
    const [bought, sold] = participantChart(day, { kind: 'grid' }, 'day').series
    expect(bought).toMatchObject({ id: 'bought', values: [2, null, 0] })
    expect(sold).toMatchObject({ id: 'sold', values: [0, null, -1.5] })
    expect(Object.is(sold.values[0], 0)).toBe(true)
  })

  it('draws battery discharged up and charged down', () => {
    const [up, down] = participantChart(day, { kind: 'battery' }, 'day').series
    expect(up.values).toEqual([1, null, 0])
    expect(down.values).toEqual([0, null, -1])
  })

  it('stacks the home by where its energy came from', () => {
    const chart = participantChart(day, { kind: 'home' }, 'day')
    expect(chart.series.map((s) => s.id)).toEqual(['fromSolar', 'fromBattery', 'fromGrid'])
    expect(chart.series.map((s) => s.values[0])).toEqual([0, 1, 2])
    expect(chart.series.map((s) => s.values[1])).toEqual([null, null, null])
    expect(chart.series.map((s) => s.values[2])).toEqual([1.5, 0, 0])
  })

  it('reads a device by its id, and reports when it has no figure', () => {
    expect(participantChart(day, { kind: 'device', id: 'car' }, 'day').series[0].values).toEqual([1.5, null, 0.5])
    const none = participantChart(day, { kind: 'device', id: 'boiler' }, 'day')
    expect(none.any).toBe(false)
    expect(none.series[0].values).toEqual([null, null, null])
  })

  it('has no forecast when the core sent none', () => {
    expect(participantChart({ ...day, solarForecast: null }, { kind: 'solar' }, 'day').forecast).toBeNull()
  })
})

describe('participantSummary', () => {
  it('sums solar and its share of the home', () => {
    const s = participantSummary(day, { kind: 'solar' })
    expect(s.stats).toEqual([{ id: 'produced', kWh: 4, money: null }])
    expect(s.share).toBeCloseTo(1.5 / 4.5)
  })

  it('gives the grid both directions with their money and the net cost', () => {
    const s = participantSummary(day, { kind: 'grid' })
    expect(s.stats).toEqual([
      { id: 'bought', kWh: 2, money: 0.6 },
      { id: 'sold', kWh: 1.5, money: 0.15 }
    ])
    expect(s.cost).toBeCloseTo(0.45)
    expect(s.estimated).toBe(false)
  })

  it('prices a device as an estimate at the average grid price', () => {
    const s = participantSummary(day, { kind: 'device', id: 'car' })
    expect(s.stats[0].kWh).toBe(2)
    expect(s.share).toBeCloseTo(2 / 4.5)
    expect(s.cost).toBeCloseTo(0.6)
    expect(s.estimated).toBe(true)
  })

  it('says nothing about a device the history does not know', () => {
    const s = participantSummary(day, { kind: 'device', id: 'boiler' })
    expect(s.any).toBe(false)
    expect(s.share).toBeNull()
    expect(s.cost).toBeNull()
  })

  it('has no cost for a device without prices', () => {
    const s = participantSummary(history({ totals: { home: 4, consumers: { car: 1 } } }), { kind: 'device', id: 'car' })
    expect(s.cost).toBeNull()
    expect(s.estimated).toBe(false)
  })
})

describe('deviceKey', () => {
  it('finds a device by label or Item when the id differs', () => {
    expect(deviceKey(day, { kind: 'device', id: 'x', label: 'car 1' })).toBe('car')
    expect(deviceKey(day, { kind: 'device', id: 'x', itemName: 'Car1_Power' })).toBe('car')
    expect(deviceKey(day, { kind: 'device', id: 'x', label: 'Other' })).toBeNull()
  })
})

describe('targets', () => {
  it('maps the bubbles of the picture', () => {
    expect(targetOfNode({ kind: 'pv' })).toEqual({ kind: 'solar' })
    expect(targetOfNode({ kind: 'house' })).toEqual({ kind: 'home' })
    expect(targetOfNode({ kind: 'other' })).toBeNull()
    expect(targetOfNode({ kind: 'consumer', participantId: 'car', label: 'Car' })).toMatchObject({ kind: 'device', id: 'car' })
  })

  it('maps the rows of the tables', () => {
    expect(targetOfSource('gridExport')).toEqual({ kind: 'grid' })
    expect(targetOfSource('batteryCharge')).toEqual({ kind: 'battery' })
    expect(targetOfSource('net')).toBeNull()
    expect(targetOfDevice({ id: '__others' })).toMatchObject({ id: '__others' })
    expect(canInspect({ kind: 'device' })).toBe(false)
  })

  it('finds the live participant of a source', () => {
    const participants = [
      { id: 'a', type: 'provider', role: 'PV' },
      { id: 'b', type: 'consumer' }
    ] as never[]
    expect(participantOf({ kind: 'solar' }, participants)?.id).toBe('a')
    expect(participantOf({ kind: 'device', id: 'b' }, participants)?.id).toBe('b')
    expect(participantOf({ kind: 'grid' }, participants)).toBeNull()
  })
})
