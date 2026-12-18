import { describe, expect, it } from 'vitest'

import {
  applyFuse,
  attentionText,
  batteryIssues,
  batteryStrategyOf,
  clearFuse,
  deviceForKind,
  deviceSentence,
  fuseFromConfig,
  fuseOverrides,
  hadOwnBudget,
  fuseLabel,
  fuseWatts,
  guessKind,
  kilowatts,
  managerLine,
  objectiveOf,
  phaseChoice,
  placeNewDevice,
  priceSentences,
  formatPrice,
  wouldHaveDone,
  priorityChanges,
  setBatteryStrategy,
  setObjective,
  setPhaseChoice,
  settingsSummary,
  siteSentences,
  wizardSteps
} from './energy-setup-plain'

describe('main fuse', () => {
  it('turns phases and amps into watts', () => {
    expect(fuseWatts(3, 25)).toBe(17250)
    expect(fuseWatts(1, 40)).toBe(9200)
    expect(fuseWatts(3, 16, 240)).toBe(11520)
  })

  it('says the power the way a person does', () => {
    expect(kilowatts(17250)).toBe('17 kW')
    expect(kilowatts(9200)).toBe('9.2 kW')
    expect(kilowatts(3680)).toBe('3.7 kW')
    expect(fuseLabel(3, 25)).toBe('3 × 25 A')
  })

  it('writes the main fuse per phase and reads it back', () => {
    const config: Record<string, string | number> = {}
    applyFuse(config, 3, 25)
    expect(config).toEqual({ phaseCurrentLimit: 25 })
    expect(fuseFromConfig(config)).toEqual({ kind: 'fuse', phases: 3, amps: 25, watts: 17250 })
    clearFuse(config)
    expect(fuseFromConfig(config)).toEqual({ kind: 'none' })
  })

  it('adds the total for a single phase, because the engine counts three', () => {
    const config: Record<string, string | number> = { nominalVoltage: 240 }
    applyFuse(config, 1, 20)
    expect(config).toEqual({ nominalVoltage: 240, phaseCurrentLimit: 20, budget: 4800 })
    expect(fuseFromConfig(config)).toEqual({ kind: 'fuse', phases: 1, amps: 20, watts: 4800 })
    applyFuse(config, 3, 20)
    expect(config).toEqual({ nominalVoltage: 240, phaseCurrentLimit: 20 })
  })

  it('counts the phases that have a current Item', () => {
    expect(fuseFromConfig({ phaseCurrentLimit: 32, phaseCurrentItems: '1:Amps_L1' })).toEqual({
      kind: 'fuse',
      phases: 1,
      amps: 32,
      watts: 7360
    })
  })

  it('leaves the limits a site set itself alone and names them', () => {
    const config: Record<string, string | number> = { budget: 17250, phaseBudgets: '1:5750,2:5750,3:5750' }
    expect(hadOwnBudget(config)).toBe(true)
    applyFuse(config, 3, 32, false)
    expect(config).toEqual({ budget: 17250, phaseBudgets: '1:5750,2:5750,3:5750', phaseCurrentLimit: 32 })
    applyFuse(config, 1, 32, false)
    expect(config.budget).toBe(17250)
    expect(fuseOverrides(config, false)).toEqual({ budget: 17250, phaseBudgets: '1:5750,2:5750,3:5750' })
    expect(fuseOverrides({ budget: 7360, phaseCurrentLimit: 32 }, true)).toEqual({})
    expect(hadOwnBudget({})).toBe(false)
  })

  it('still reads a fuse written as power limits', () => {
    expect(fuseFromConfig({ budget: 17250, phaseBudgets: '1:5750,2:5750,3:5750' })).toEqual({
      kind: 'fuse',
      phases: 3,
      amps: 25,
      watts: 17250
    })
    expect(fuseFromConfig({ budget: 4800, phaseBudgets: '1:4800', nominalVoltage: 240 })).toEqual({
      kind: 'fuse',
      phases: 1,
      amps: 20,
      watts: 4800
    })
  })

  it('finds a common fuse from the total alone', () => {
    expect(fuseFromConfig({ budget: 17250 })).toEqual({ kind: 'fuse', phases: 3, amps: 25, watts: 17250 })
    expect(fuseFromConfig({ budget: 9200 })).toEqual({ kind: 'fuse', phases: 1, amps: 40, watts: 9200 })
  })

  it('keeps a limit it cannot describe as custom', () => {
    expect(fuseFromConfig({ budget: 12345 })).toEqual({ kind: 'custom', watts: 12345 })
    expect(fuseFromConfig({ phaseBudgets: '1:5000,2:4000' })).toEqual({ kind: 'custom', watts: undefined })
    expect(fuseFromConfig({ budget: 20000, phaseBudgets: '1:5750,2:5750,3:5750' })).toEqual({ kind: 'custom', watts: 20000 })
  })
})

describe('wizard steps', () => {
  it('asks about the fuse only to protect and about the goal only to save', () => {
    expect(wizardSteps({ save: true, protect: true })).toEqual([
      'goals',
      'grid',
      'prices',
      'solar',
      'battery',
      'fuse',
      'devices',
      'objective',
      'review'
    ])
    expect(wizardSteps({ save: false, protect: true })).not.toContain('objective')
    expect(wizardSteps({ save: true, protect: false })).not.toContain('fuse')
    expect(wizardSteps({ save: true, protect: true }, false)).not.toContain('objective')
  })

  it('asks what power costs only to save, and only when prices can be set', () => {
    expect(wizardSteps({ save: false, protect: true })).not.toContain('prices')
    expect(wizardSteps({ save: true, protect: true }, true, false)).not.toContain('prices')
  })
})

describe('goal', () => {
  it('defaults to cost and leaves the default out', () => {
    expect(objectiveOf({})).toBe('cost')
    expect(objectiveOf({ objective: 'carbon' })).toBe('carbon')
    expect(objectiveOf({ objective: 'invented' })).toBe('cost')
    const config: Record<string, string> = { objective: 'carbon' }
    setObjective(config, 'cost', {})
    expect(config).toEqual({})
    setObjective(config, 'self-consumption', {})
    expect(config.objective).toBe('self-consumption')
    setObjective(config, 'cost', { objective: 'carbon' })
    expect(config.objective).toBe('cost')
  })
})

describe('device sentences', () => {
  it('says what each profile does', () => {
    expect(deviceSentence({ profile: 'simple' }).key).toBe('simple.solar')
    expect(deviceSentence({ profile: 'simple', level: 'encouraged' }).key).toBe('simple.good')
    expect(deviceSentence({ profile: 'batch' }).key).toBe('batch')
    expect(deviceSentence({ profile: 'mode' }).key).toBe('mode')
    expect(deviceSentence({}).key).toBe('unknown')
  })

  it('adds the fuse limit only when there is one', () => {
    expect(deviceSentence({ profile: 'controllable', min: '6 A', max: '16 A' }, true)).toEqual({
      key: 'controllable.range.fuse',
      params: { min: '6 A', max: '16 A' }
    })
    expect(deviceSentence({ profile: 'controllable' }).key).toBe('controllable')
    expect(deviceSentence({ profile: 'controllable', min: '6 A', max: '16 A', belowMinimum: 'hold' }).key).toBe('controllable.hold.range')
  })

  it('says a hands-off device is only watched', () => {
    expect(deviceSentence({ profile: 'simple', handsOff: true }).key).toBe('watched')
    expect(deviceSentence({ profile: 'simple', handsOff: 'true' }).key).toBe('watched')
  })
})

describe('device kinds', () => {
  it('starts a washing machine as a program and a charger as a setpoint', () => {
    expect(deviceForKind('dishwasher', { name: 'Dw', type: 'Switch' }).config.profile).toBe('batch')
    expect(deviceForKind('charger', { name: 'Ev', type: 'Number:ElectricCurrent' }).config.profile).toBe('controllable')
    expect(deviceForKind('boiler', { name: 'B', type: 'Switch' }).config.profile).toBe('simple')
  })

  it('keeps an Item that can only be read as watched', () => {
    const decl = deviceForKind('dishwasher', { name: 'P', type: 'Number:Power', tags: ['Measurement'] })
    expect(decl.config.handsOff).toBe(true)
    expect(decl.config.profile).not.toBe('batch')
  })

  it('guesses the kind from the name', () => {
    expect(guessKind({ name: 'EV_Charger_Current' })).toBe('charger')
    expect(guessKind({ name: 'Boiler_Switch' })).toBe('boiler')
    expect(guessKind({ name: 'X', label: 'Dishwasher' })).toBe('dishwasher')
    expect(guessKind({ name: 'Lamp' })).toBe('other')
  })

  it('reads whole words, not letters inside other words', () => {
    for (const name of ['Device_Power', 'Water_Level', 'Card_Reader', 'Battery_Discharge', 'Never', 'Ontlaad_Vermogen']) {
      expect(guessKind({ name })).toBe('other')
    }
    expect(guessKind({ name: 'Car3_Status_OCPP' })).toBe('charger')
    expect(guessKind({ name: 'EVCharger_Current' })).toBe('charger')
    expect(guessKind({ name: 'garage', label: 'Wallbox garage' })).toBe('charger')
    expect(guessKind({ name: 'Laadpaal_Stroom' })).toBe('charger')
    expect(guessKind({ name: 'HeatPump_Mode' })).toBe('heatpump')
    expect(guessKind({ name: 'Washing_Machine_Power' })).toBe('washer')
    expect(guessKind({ name: 'DishWasher_Switch' })).toBe('dishwasher')
  })

  it('trusts the semantic equipment tag before the name', () => {
    expect(guessKind({ name: 'Kitchen_Switch', tags: ['Dishwasher'] })).toBe('dishwasher')
    expect(guessKind({ name: 'X', metadata: { semantics: { value: 'Equipment_HVAC_HeatPump' } } })).toBe('heatpump')
    expect(guessKind({ name: 'Car_Charger_Power', tags: ['Battery'] })).toBe('other')
    const items = [{ name: 'gGarage', tags: ['EVSE'] }]
    expect(guessKind({ name: 'Garage_Current', groupNames: ['gGarage'] }, items)).toBe('charger')
  })

  it('fills in the current range of a home charger', () => {
    const config = deviceForKind('charger', { name: 'Ev', type: 'Number:ElectricCurrent' }).config
    expect(config).toMatchObject({ profile: 'controllable', min: '6 A', max: '16 A' })
    expect(deviceForKind('charger', { name: 'Ev', type: 'Number:Power' }).config.min).toBeUndefined()
    expect(deviceForKind('charger', { name: 'Ev', type: 'Dimmer' }).config.min).toBeUndefined()
  })

  it('reads and writes the phases as buttons', () => {
    expect(phaseChoice('')).toEqual({ kind: 'none' })
    expect(phaseChoice('2')).toEqual({ kind: 'one', phase: 2 })
    expect(phaseChoice('3, 1,2')).toEqual({ kind: 'three' })
    expect(phaseChoice('1,2')).toEqual({ kind: 'other', text: '1,2' })
    const config: Record<string, string> = {}
    setPhaseChoice(config, { kind: 'three' })
    expect(config.phases).toBe('1,2,3')
    setPhaseChoice(config, { kind: 'one', phase: 3 })
    expect(config.phases).toBe('3')
    setPhaseChoice(config, { kind: 'none' })
    expect(config).toEqual({})
  })
})

describe('home battery', () => {
  it('only stores solar unless told otherwise, and leaves the default out', () => {
    expect(batteryStrategyOf({})).toBe('self-consumption')
    const config: Record<string, string> = {}
    setBatteryStrategy(config, 'price-aware')
    expect(config.batteryStrategy).toBe('price-aware')
    setBatteryStrategy(config, 'self-consumption')
    expect(config).toEqual({})
    setBatteryStrategy(config, 'self-consumption', { batteryStrategy: 'price-aware' })
    expect(config.batteryStrategy).toBe('self-consumption')
  })

  it('says what is wrong with the battery settings', () => {
    expect(batteryIssues({ batteryCapacity: 10, batteryReserveSoc: 20 })).toEqual([])
    expect(batteryIssues({ batteryStrategy: 'price-aware' }).map((i) => i.key)).toEqual(['priceAware'])
    expect(batteryIssues({ batteryCapacity: 'ten', batteryReserveSoc: 120 }).map((i) => i.key)).toEqual(['capacity', 'reserve'])
    expect(batteryIssues({ batteryCapacity: 0 }).map((i) => i.key)).toEqual(['capacity'])
  })
})

describe('setup summary', () => {
  it('lists what is set up in the order a person thinks of it', () => {
    const parts = settingsSummary({
      roles: ['grid', 'pv', 'battery'],
      fuse: { kind: 'fuse', phases: 3, amps: 25, watts: 17250 },
      devices: 4
    })
    expect(parts.map((p) => p.key)).toEqual(['source.pv', 'source.grid', 'source.battery', 'fuse', 'devices'])
    expect(parts[3].params.fuse).toBe('3 × 25 A')
    expect(parts[4].params.count).toBe(4)
  })

  it('leaves out what is missing and says one device in the singular', () => {
    const parts = settingsSummary({ roles: ['grid'], fuse: { kind: 'none' }, devices: 1 })
    expect(parts.map((p) => p.key)).toEqual(['source.grid', 'devices.one'])
  })

  it('names a limit that is not a common fuse by its power', () => {
    const parts = settingsSummary({ roles: [], fuse: { kind: 'custom', watts: 12000 }, devices: 0 })
    expect(parts[0]).toEqual({ key: 'fuse.limit', params: { power: '12 kW' } })
  })
})

describe('manager line', () => {
  it('says whether it only watches or switches', () => {
    expect(managerLine('shadow', 2, 2).key).toBe('manager.watching')
    expect(managerLine('live', 0, 2).key).toBe('manager.watching')
    expect(managerLine('live', 2, 2)).toEqual({ key: 'manager.automatic', params: { count: 2 } })
    expect(managerLine('live', 1, 2)).toEqual({ key: 'manager.partly', params: { count: 1, total: 2 } })
    expect(managerLine('stopped', 2, 2).key).toBe('manager.stopped')
    expect(managerLine('idle', 2, 2).key).toBe('manager.idle')
  })
})

describe('review sentences', () => {
  it('names the fuse and the goal that were chosen', () => {
    const engine: Record<string, string | number> = {}
    applyFuse(engine, 3, 25)
    const lines = siteSentences(engine, { objective: 'carbon' }, { save: true, protect: true })
    expect(lines.map((l) => l.key)).toEqual(['review.fuse', 'review.goal.carbon'])
    expect(lines[0].params).toEqual({ fuse: '3 × 25 A', power: '17 kW' })
    expect(siteSentences(engine, {}, { save: false, protect: false })).toEqual([])
  })
})

describe('attention text', () => {
  it('keeps the first part of the reason', () => {
    expect(attentionText('Profile is missing. Fix it. More')).toBe('Profile is missing')
    expect(attentionText(undefined)).toBe('')
  })
})

describe('device order', () => {
  const order = [
    { id: 'A', priority: 10 },
    { id: 'B', priority: 20 },
    { id: 'C', priority: 30 }
  ]

  it('swaps two neighbours and changes only those two', () => {
    expect(priorityChanges(order, 2, -1)).toEqual({ C: 20, B: 30 })
    expect(priorityChanges(order, 0, 1)).toEqual({ B: 10, A: 20 })
  })

  it('numbers a list anew when its priorities were not in steps', () => {
    expect(priorityChanges([{ id: 'A', priority: 40 }, { id: 'B' }], 1, -1)).toEqual({ B: 10, A: 20 })
  })

  it('does nothing at the ends of the list', () => {
    expect(priorityChanges(order, 0, -1)).toEqual({})
    expect(priorityChanges(order, 2, 1)).toEqual({})
  })
})

describe('prices', () => {
  it('says what is paid and what comes back', () => {
    const lines = priceSentences({ fixedPrice: 0.3, feedInFixedPrice: 0.05, currency: 'EUR' })
    expect(lines[0]).toEqual({ key: 'price.buy.fixed', params: { price: '€0.30' } })
    expect(lines[1]).toEqual({ key: 'price.sell.fixed', params: { price: '€0.05' } })
  })

  it('names a price source and says when nothing comes back', () => {
    const lines = priceSentences({ item: 'Spot' }, { Spot: 'Spot price' })
    expect(lines).toEqual([
      { key: 'price.buy.item', params: { item: 'Spot price' } },
      { key: 'price.sell.none', params: {} }
    ])
  })

  it('keeps the decimals a small price needs', () => {
    expect(formatPrice(0.1234, 'EUR')).toBe('€0.1234')
    expect(formatPrice(0.3, 'nonsense')).toBe('€0.30')
  })
})

describe('a new device in the order', () => {
  const order = [
    { id: 'A', priority: 10 },
    { id: 'B', priority: 20 }
  ]

  it('goes first, in the middle or last and moves only those after it', () => {
    expect(placeNewDevice(order, 'N', 2)).toEqual({ N: 30 })
    expect(placeNewDevice(order, 'N', 1)).toEqual({ B: 30, N: 20 })
    expect(placeNewDevice(order, 'N', 0)).toEqual({ A: 20, B: 30, N: 10 })
    expect(placeNewDevice([], 'N', 0)).toEqual({ N: 10 })
  })
})

describe('what it would have done', () => {
  const now = Date.parse('2026-12-05T15:00:00Z')
  const d = (over: Record<string, string>) => ({
    cycle: '2026-12-05T14:00:00Z',
    status: 'SHADOWED',
    action: 'ON',
    participantId: 'Boiler',
    participantLabel: 'Boiler',
    reason: 'Surplus of 3 kW. More',
    ...over
  })

  it('lists watched decisions of the last hours with their reason', () => {
    const lines = wouldHaveDone(
      [d({}), d({ status: 'APPLIED', participantId: 'X' }), d({ cycle: '2026-12-04T01:00:00Z', participantId: 'Old' })],
      now
    )
    expect(lines).toEqual([{ key: 'would.on.reason', params: { name: 'Boiler', value: '', reason: 'Surplus of 3 kW' } }])
  })

  it('reads a current and leaves out a repeated order', () => {
    const lines = wouldHaveDone(
      [
        d({ participantId: 'Ev', participantLabel: 'EV', action: 'current:10 A', reason: '' }),
        d({ participantId: 'Ev', participantLabel: 'EV', action: 'current:10 A', reason: '', cycle: '2026-12-05T14:05:00Z' })
      ],
      now
    )
    expect(lines).toEqual([{ key: 'would.set', params: { name: 'EV', value: '10 A', reason: '' } }])
  })
})
