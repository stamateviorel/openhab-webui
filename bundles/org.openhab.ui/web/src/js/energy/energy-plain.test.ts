import { describe, expect, it } from 'vitest'

import { forecastNote, levelChip, managerLine, savingParts, timelineEntries, timelineSentence, todayTiles } from './energy-plain'
import type { ReasonFormat } from './energy-reasons'
import type { EnergyDecision } from './energy-types'

describe('managerLine', () => {
  it('reports each state of the engine', () => {
    expect(managerLine('stopped', 4).id).toBe('stopped')
    expect(managerLine('shadow', 4).id).toBe('watching')
    expect(managerLine('idle', 4).id).toBe('notConnected')
    expect(managerLine('live', 2)).toEqual({ id: 'automatic', devices: 2 })
    expect(managerLine('active', 3)).toEqual({ id: 'automatic', devices: 3 })
  })

  it('says how many devices are handed over when only some are', () => {
    expect(managerLine('live', 4, { live: 1, total: 4 })).toEqual({ id: 'partial', devices: 1, total: 4 })
  })
})

describe('levelChip', () => {
  it('shows a chip only when levels are set up', () => {
    expect(levelChip(2, true)?.color).toBe('green')
    expect(levelChip(2, false)).toBeNull()
    expect(levelChip(-1, true)).toBeNull()
  })
})

describe('todayTiles', () => {
  it('builds the four tiles with money when prices are known', () => {
    const tiles = todayTiles({ solar: 18, gridImport: 6, cost: 1.8, gridExport: 4, compensation: 0.3, selfSufficiency: 0.72 })
    expect(tiles).toEqual([
      { id: 'solar', kWh: 18 },
      { id: 'bought', kWh: 6, money: 1.8 },
      { id: 'sold', kWh: 4, money: 0.3 },
      { id: 'own', fraction: 0.72 }
    ])
  })

  it('leaves out money without prices and tiles without figures', () => {
    expect(todayTiles({ gridImport: 2, gridExport: 0 })).toEqual([{ id: 'bought', kWh: 2 }])
    expect(todayTiles(null)).toEqual([])
  })
})

describe('timelineEntries', () => {
  const now = new Date(2026, 11, 5, 15, 0).getTime()
  const at = (h: number, m = 0) => new Date(2026, 11, 5, h, m).toISOString()
  const decision = (over: Partial<EnergyDecision>): EnergyDecision => ({
    participantId: 'Boiler_Switch',
    algorithmId: 'default-surplus',
    priority: 40,
    kind: 'OPTIMIZATION',
    status: 'APPLIED',
    action: 'ON',
    reason: 'surplus covers its threshold of 500 W',
    cycle: at(12, 40),
    shadow: false,
    ...over
  })

  it('turns applied decisions into entries, newest first', () => {
    const entries = timelineEntries(
      [decision({}), decision({ participantId: 'EV', action: 'current=10 A', cycle: at(14, 5), reason: 'peak limit near' })],
      { Boiler_Switch: 'Boiler', EV: 'Car charger' },
      {},
      now
    )
    expect(entries.map((e) => [e.name, e.verb, e.value, e.reason])).toEqual([
      ['Car charger', 'current', '10 A', 'fuse'],
      ['Boiler', 'on', '', 'spareSolar']
    ])
    expect(entries[0].watching).toBe(false)
  })

  it('marks what was only watched', () => {
    const [entry] = timelineEntries([decision({ status: 'SHADOWED', shadow: true })], {}, {}, now)
    expect(entry.watching).toBe(true)
    expect(entry.name).toBe('Boiler_Switch')
  })

  it('lists what happened on an earlier day only when asked', () => {
    const yesterday = decision({ cycle: new Date(2026, 11, 4, 12).toISOString() })
    expect(timelineEntries([yesterday], {}, {}, now)).toEqual([])
    expect(timelineEntries([yesterday], {}, {}, now, true)).toHaveLength(1)
  })

  it('says an entry in a sentence with its reason', () => {
    const t = (key: string, params?: Record<string, string>) => `${key}|${params?.name ?? ''}|${params?.value ?? ''}`
    const [on] = timelineEntries([decision({})], { Boiler_Switch: 'Boiler' }, {}, now)
    expect(timelineSentence(on, t)).toBe('energy.page.did.on|Boiler| — energy.page.reason.spareSolar||')
    const [watched] = timelineEntries([decision({ status: 'SHADOWED', shadow: true, reason: 'because' })], {}, {}, now)
    expect(timelineSentence(watched, t)).toContain('energy.page.did.on.watch|Boiler_Switch|')
    expect(timelineSentence(watched, t)).toContain(' — because')
  })

  it('words a reason code with its figures, and falls back to the text when there are no words for it', () => {
    const fmt = { power: (w: number) => `${w / 1000} kW` } as ReasonFormat
    const t = (key: string, params?: Record<string, string>) =>
      key === 'energy.why.SURPLUS_SETPOINT' ? `${params?.surplusW} spare solar` : `${params?.name ?? ''} ${params?.value ?? ''}`.trim()
    const coded = decision({ action: 'current=7 A', reason: 'whatever', reasonCode: 'SURPLUS_SETPOINT', reasonParams: { surplusW: 5000 } })
    const [entry] = timelineEntries([coded], { Boiler_Switch: 'Car 1' }, {}, now)
    expect(timelineSentence(entry, t, fmt)).toBe('Car 1 7 A — 5 kW spare solar')
    const [plain] = timelineEntries([decision({ reason: 'a script said so', reasonCode: 'SCRIPTED' })], {}, {}, now)
    expect(timelineSentence(plain, t, fmt)).toBe('Boiler_Switch — a script said so')
  })

  it('reads a stop in amps as a pause', () => {
    const entries = timelineEntries([decision({ action: 'stop', status: 'STOPPED' })], {}, { Boiler_Switch: 'A' }, now)
    expect(entries[0].verb).toBe('pause')
    expect(timelineEntries([decision({ action: 'stop', status: 'APPLIED' })], {}, { Boiler_Switch: 'W' }, now)[0].verb).toBe('stop')
  })

  it('keeps the engine text for a reason it does not know and says when a switch failed', () => {
    const [entry] = timelineEntries([decision({ status: 'REJECTED', reason: 'the item did not answer.' })], {}, {}, now)
    expect(entry.verb).toBe('failed')
    expect(entry.reason).toBe('text')
    expect(entry.reasonText).toBe('the item did not answer')
  })

  it('leaves out other days and decisions that changed nothing', () => {
    const yesterday = new Date(2026, 11, 4, 12).toISOString()
    expect(
      timelineEntries([decision({ cycle: yesterday }), decision({ status: 'SUPERSEDED' }), decision({ status: 'DEFERRED' })], {}, {}, now)
    ).toEqual([])
  })
})

describe('savings', () => {
  it('adds a saved tile from the total', () => {
    const tiles = todayTiles({ gridImport: 91.7, saved: { total: 0.69, loadShifting: -0.42, selfConsumption: 1.11 } })
    expect(tiles.at(-1)).toEqual({ id: 'saved', money: 0.69 })
    expect(todayTiles({ gridImport: 1, saved: { selfConsumption: 1 } }).map((t) => t.id)).toEqual(['bought'])
  })

  it('splits the saving into solar and timing and says when timing cost money', () => {
    const { parts, negative } = savingParts({
      loadShifting: -0.4174,
      averageImportPrice: 0.3043,
      pricedImport: 91.68,
      selfConsumedSolar: 3.56,
      selfConsumption: 1.109,
      total: 0.6916
    })
    expect(negative).toBe(true)
    expect(parts).toEqual([
      { id: 'solar', money: 1.109, kWh: 3.56 },
      { id: 'timing', money: -0.4174, kWh: 91.68, averagePrice: 0.3043 }
    ])
    expect(savingParts({ loadShifting: 0.62 }).negative).toBe(false)
    expect(savingParts(null)).toEqual({ parts: [], negative: false })
    expect(savingParts({ loadShifting: null, selfConsumption: 2 }).parts.map((p) => p.id)).toEqual(['solar'])
  })
})

describe('forecastNote', () => {
  it('gives the corrected forecast first and tells whether the provider differs', () => {
    expect(forecastNote({ todayForecastKwh: 8.39, todayCorrectedKwh: 3.56, learnedDays: 6 })).toEqual({
      corrected: 3.56,
      raw: 8.39,
      differs: true,
      learnedDays: 6
    })
    expect(forecastNote({ todayForecastKwh: 8, todayCorrectedKwh: 8.02, learnedDays: 0 })).toEqual({
      corrected: 8.02,
      raw: 8,
      differs: false,
      learnedDays: null
    })
    expect(forecastNote({ todayForecastKwh: 5 })?.corrected).toBe(5)
    expect(forecastNote(null)).toBeNull()
    expect(forecastNote({ factor: 0.4 })).toBeNull()
  })
})
