import { describe, expect, it } from 'vitest'

import { planLines, priceStretches, type PlanFormat } from './energy-plan'
import type { EnergyPlan } from './energy-types'

const NOW = Date.parse('2026-12-18T10:00:00Z')
const hhmm = (ms: number) => new Date(ms).toISOString().slice(11, 16)
const fmt: PlanFormat = {
  time: hhmm,
  when: (ms) => `at ${hhmm(ms)}`,
  clock: hhmm,
  period: (from, to, now) => (from <= now ? `until ${hhmm(to)}` : `${hhmm(from)}–${hhmm(to)}`),
  price: (v) => `€${v.toFixed(2)}`,
  kwh: (v) => `${v.toFixed(1)} kWh`,
  percent: (v) => `${Math.round(v)} %`
}

function plan(extra: Partial<EnergyPlan> = {}): EnergyPlan {
  return { currency: 'EUR', levels: [], batteries: [], starts: [], solar: [], ...extra }
}

/** Quarter-hour price slots from `from` on, one price per hour as given. */
function hourly(from: string, prices: number[]): EnergyPlan['levels'] {
  const start = Date.parse(from)
  return prices.flatMap((price, hour) =>
    [0, 1, 2, 3].map((q) => {
      const at = start + hour * 3600000 + q * 900000
      return { start: new Date(at).toISOString(), end: new Date(at + 900000).toISOString(), level: 'NORMAL', price }
    })
  )
}

describe('planLines', () => {
  it('says nothing without a plan or with empty sections', () => {
    expect(planLines(null, NOW, fmt)).toEqual([])
    expect(planLines(plan(), NOW, fmt)).toEqual([])
  })

  it('tells when a device starts, in the cheapest hours before its deadline, with its slots', () => {
    const lines = planLines(
      plan({
        starts: [
          {
            participantId: 'Boiler',
            participantLabel: 'Boiler',
            start: '2026-12-18T14:30:00Z',
            latest: false,
            deadline: '2026-12-18T18:00:00Z',
            reasonCode: 'DEMAND_BEST_SLOTS',
            reasonParams: { missingKWh: 4.0 },
            slots: [
              { start: '2026-12-18T14:30:00Z', end: '2026-12-18T15:00:00Z' },
              { start: '2026-12-18T15:00:00Z', end: '2026-12-18T15:30:00Z' },
              { start: '2026-12-18T16:15:00Z', end: '2026-12-18T18:00:00Z' }
            ]
          }
        ]
      }),
      NOW,
      fmt
    )
    expect(lines).toHaveLength(1)
    expect(lines[0].key).toBe('start.cheapest')
    expect(lines[0].params).toEqual({ name: 'Boiler', when: 'at 14:30', deadline: '18:00' })
    expect(lines[0].facts).toEqual([
      { key: 'fact.slots', params: { slots: '14:30–15:30, 16:15–18:00' } },
      { key: 'fact.missing', params: { energy: '4.0 kWh' } }
    ])
  })

  it('leaves out starts beyond the next 24 hours and words a latest start', () => {
    const lines = planLines(
      plan({
        starts: [
          { participantId: 'Far', start: '2026-12-19T12:00:00Z' },
          { participantId: 'Washer', start: '2026-12-18T20:00:00Z', latest: true, reasonCode: 'PROGRAM_MAX_WAIT' },
          { participantId: 'Dryer', start: '2026-12-18T09:00:00Z' }
        ]
      }),
      NOW,
      fmt
    )
    expect(lines.map((l) => [l.params.name, l.key])).toEqual([
      ['Dryer', 'start.now'],
      ['Washer', 'start.latest']
    ])
  })

  it('keeps the engine words for a start it has no code for', () => {
    const [line] = planLines(
      plan({ starts: [{ participantId: 'X', start: '2026-12-18T12:00:00Z', reason: 'a script said so' }] }),
      NOW,
      fmt
    )
    expect(line.key).toBe('start.at')
    expect(line.facts).toEqual([{ key: 'fact.reason', params: { reason: 'a script said so' } }])
  })

  it('tells the battery windows with their prices', () => {
    const lines = planLines(
      plan({
        batteries: [
          {
            participantId: 'Battery',
            soc: 34,
            reserveSoc: 10,
            windows: [
              { mode: 'SELF_CONSUMPTION', start: '2026-12-18T09:00:00Z', end: '2026-12-18T13:00:00Z', targetSoc: 10 },
              {
                mode: 'GRID_CHARGE',
                start: '2026-12-18T13:00:00Z',
                end: '2026-12-18T16:00:00Z',
                energyKWh: 6.2,
                pricePaid: 0.2011,
                priceCovered: 0.3954,
                coveredFrom: '2026-12-18T17:00:00Z',
                coveredUntil: '2026-12-18T20:00:00Z',
                targetSoc: 69
              },
              { mode: 'HOLD', start: '2026-12-18T16:00:00Z', end: '2026-12-18T18:00:00Z', pricePaid: 0.24, priceCovered: 0.41 }
            ]
          }
        ]
      }),
      NOW,
      fmt
    )
    expect(lines.map((l) => [l.key, l.params.period])).toEqual([
      ['battery.self', 'until 13:00'],
      ['battery.charge', '13:00–16:00'],
      ['battery.hold', '16:00–18:00']
    ])
    expect(lines[0].facts.map((f) => f.key)).toEqual(['fact.soc', 'fact.reserve'])
    expect(lines[1].facts).toEqual([
      { key: 'fact.chargePrices', params: { paid: '€0.20', covered: '€0.40' } },
      { key: 'fact.coveredFor', params: { period: '17:00–20:00' } },
      { key: 'fact.energy', params: { energy: '6.2 kWh' } },
      { key: 'fact.target', params: { soc: '69 %' } }
    ])
  })

  it('says a battery at its reserve does not cover the house', () => {
    const [line] = planLines(
      plan({
        batteries: [
          {
            participantId: 'Battery_load',
            participantLabel: 'Batterijbelasting',
            soc: 39,
            reserveSoc: 40,
            windows: [{ mode: 'SELF_CONSUMPTION', start: '2026-12-18T09:15:00Z', end: '2026-12-19T23:00:00Z', targetSoc: 40 }]
          }
        ]
      }),
      NOW,
      fmt
    )
    expect(line.key).toBe('battery.selfLow')
    expect(line.facts).toEqual([
      { key: 'fact.soc', params: { soc: '39 %' } },
      { key: 'fact.reserve', params: { reserve: '40 %' } }
    ])
  })

  it('shows the battery note when there is no plan', () => {
    const [line] = planLines(plan({ batteries: [{ participantId: 'B', soc: 50, note: 'no prices', windows: [] }] }), NOW, fmt)
    expect(line.key).toBe('battery.noPlan')
    expect(line.facts.map((f) => f.key)).toEqual(['fact.soc', 'fact.note'])
  })

  it('names each battery when there are several', () => {
    const lines = planLines(
      plan({
        batteries: [
          { participantId: 'A', participantLabel: 'Garage', windows: [] },
          { participantId: 'B', windows: [] }
        ]
      }),
      NOW,
      fmt
    )
    expect(lines.map((l) => [l.key, l.params.name])).toEqual([
      ['battery.named.noPlan', 'Garage'],
      ['battery.named.noPlan', 'B']
    ])
  })

  it('names the cheapest and the dearest two hours, with the price now', () => {
    const levels = hourly('2026-12-18T10:00:00Z', [0.3, 0.3, 0.2, 0.2, 0.3, 0.4, 0.46, 0.3])
    const lines = planLines(plan({ levels }), NOW, fmt)
    expect(lines.map((l) => [l.key, l.params.period, l.params.price])).toEqual([
      ['price.cheapest', '12:00–14:00', '€0.20'],
      ['price.dearest', '15:00–17:00', '€0.43']
    ])
    expect(lines[0].facts).toEqual([{ key: 'fact.priceNow', params: { price: '€0.30' } }])
  })

  it('says nothing about prices that are flat or too short', () => {
    expect(planLines(plan({ levels: hourly('2026-12-18T10:00:00Z', [0.3, 0.3, 0.3, 0.3]) }), NOW, fmt)).toEqual([])
    expect(priceStretches(plan({ levels: hourly('2026-12-18T10:00:00Z', [0.3]) }), NOW)).toBeNull()
  })

  it('does not join price slots across a gap', () => {
    const levels = [...hourly('2026-12-18T10:00:00Z', [0.1]), ...hourly('2026-12-18T12:00:00Z', [0.5, 0.5])]
    expect(priceStretches(plan({ levels }), NOW)?.cheapest.from).toBe(Date.parse('2026-12-18T12:00:00Z'))
  })

  it('gives the corrected sun as the main figure and the provider beside it', () => {
    const solar = [
      { start: '2026-12-18T11:00:00Z', end: '2026-12-18T12:00:00Z', rawKWh: 2, correctedKWh: 1.4 },
      { start: '2026-12-18T12:00:00Z', end: '2026-12-18T13:00:00Z', rawKWh: 3, correctedKWh: 2.2 },
      { start: '2026-12-19T03:00:00Z', end: '2026-12-19T04:00:00Z', rawKWh: 0, correctedKWh: 0 }
    ]
    const [line] = planLines(plan({ solar }), NOW, fmt, 6)
    expect(line.key).toBe('solar.today')
    expect(line.params).toEqual({ energy: '3.6 kWh' })
    expect(line.facts).toEqual([
      { key: 'fact.solarLearned', params: { raw: '5.0 kWh', days: '6' } },
      { key: 'fact.solarPeak', params: { time: '12:00' } }
    ])
    expect(planLines(plan({ solar }), NOW, fmt)[0].facts[0].key).toBe('fact.solarRaw')
  })

  it('puts the lines in time order', () => {
    const lines = planLines(
      plan({
        starts: [{ participantId: 'Boiler', start: '2026-12-18T15:00:00Z' }],
        batteries: [{ participantId: 'B', windows: [{ mode: 'HOLD', start: '2026-12-18T12:00:00Z', end: '2026-12-18T13:00:00Z' }] }],
        solar: [{ start: '2026-12-18T11:00:00Z', end: '2026-12-18T12:00:00Z', rawKWh: 1, correctedKWh: 1 }]
      }),
      NOW,
      fmt
    )
    expect(lines.map((l) => l.kind)).toEqual(['solar', 'battery', 'start'])
  })
})
