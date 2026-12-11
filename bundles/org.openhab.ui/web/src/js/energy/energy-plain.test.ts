import { describe, expect, it } from 'vitest'

import { levelChip, managerLine, statusSentence, timelineEntries, timelineSentence, todayTiles } from './energy-plain'
import type { EnergyDecision, EnergyFlows } from './energy-types'

const flows = (over: Partial<EnergyFlows>): EnergyFlows => ({
  timestamp: '',
  participants: [],
  house: 2000,
  grid: 0,
  pv: 0,
  battery: 0,
  ...over
})

describe('statusSentence', () => {
  it('says nothing is known before the first reading', () => {
    expect(statusSentence(null).id).toBe('unknown')
    expect(statusSentence(flows({ house: null })).id).toBe('unknown')
  })

  it('says what is sold when the grid takes power', () => {
    expect(statusSentence(flows({ grid: 1800, pv: 3800 }))).toEqual({ id: 'selling', watts: 1800 })
  })

  it('does not call a trickle selling', () => {
    expect(statusSentence(flows({ grid: 40, pv: 2040 })).id).toBe('solarCovers')
  })

  it('gives the share the sun covers while some power is bought', () => {
    expect(statusSentence(flows({ house: 2000, grid: -400, pv: 1600 }))).toEqual({ id: 'solarCovers', percent: 80 })
  })

  it('says solar covers all when nothing is bought', () => {
    expect(statusSentence(flows({ grid: 0, pv: 2000 }))).toEqual({ id: 'solarCovers', percent: 100 })
  })

  it('names the battery when it carries the house', () => {
    expect(statusSentence(flows({ battery: -2000 })).id).toBe('batteryPowers')
    expect(statusSentence(flows({ battery: -1000, grid: -1000 })).id).toBe('batteryAndGrid')
  })

  it('says everything comes from the grid at night', () => {
    expect(statusSentence(flows({ grid: -2000 })).id).toBe('allGrid')
  })

  it('has a sentence for a house that uses almost nothing', () => {
    expect(statusSentence(flows({ house: 0 })).id).toBe('quiet')
  })
})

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
