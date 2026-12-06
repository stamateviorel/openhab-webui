import { describe, it, expect } from 'vitest'
import {
  assignPriorities,
  commitDeclarations,
  deviceDefaults,
  desiredDeclarations,
  draftFromOriginals,
  fuseFromBudgets,
  originalsFromItems,
  phaseBudgetsFor,
  planDraft,
  setInvert,
  slotFor,
  solarForecastSource,
  summaryLines,
  withSolarForecastSource,
  type SetupItem
} from './energy-setup'

const items: SetupItem[] = [
  { name: 'Grid', metadata: { energy: { value: 'provider', config: { role: 'grid', vendorNote: 'keep me' }, editable: false } } },
  { name: 'Sun', metadata: { energy: { value: 'provider', config: { role: 'solar', invert: true }, editable: true } } },
  {
    name: 'Bat',
    metadata: {
      energy: { value: 'provider', config: { role: 'battery', soc: 'Soc', control: 'Set', min: '-5000', max: '5000' }, editable: true }
    }
  },
  { name: 'Boiler', metadata: { energy: { value: 'consumer', config: { profile: 'simple', priority: '40' }, editable: true } } },
  {
    name: 'Ev',
    metadata: { energy: { value: 'consumer', config: { profile: 'controllable', min: '6 A', max: '16 A', priority: 30 }, editable: true } }
  },
  { name: 'Broken', metadata: { energy: { value: 'nonsense', config: {} } } },
  { name: 'Plain' }
]

describe('energy setup model', () => {
  const originals = originalsFromItems(items)

  it('reads the declarations and their origin', () => {
    expect([...originals.keys()]).toEqual(['Grid', 'Sun', 'Bat', 'Boiler', 'Ev', 'Broken'])
    expect(originals.get('Grid')?.editable).toBe(false)
  })

  it('fills the slots from the declarations, devices in priority order, leaving the unreadable one alone', () => {
    const draft = draftFromOriginals(originals)
    expect(draft.grid?.item).toBe('Grid')
    expect(draft.pv.map((s) => s.item)).toEqual(['Sun'])
    expect(draft.battery?.item).toBe('Bat')
    expect(draft.devices.map((s) => s.item)).toEqual(['Ev', 'Boiler'])
    expect(draft.loaded).not.toContain('Broken')
  })

  it('changes nothing when nothing was edited, and never drops keys it does not show', () => {
    const draft = draftFromOriginals(originals)
    const desired = desiredDeclarations(draft)
    expect(desired.get('Grid')?.config.vendorNote).toBe('keep me')
    // a legacy alias is rewritten to its canonical role: this is the only difference
    expect(planDraft(draft, originals).map((c) => [c.itemName, c.keys.map((k) => k.key)])).toEqual([['Sun', ['role']]])
  })

  it('flips invert, adds a device, removes one and marks file-defined Items', () => {
    const draft = draftFromOriginals(originals)
    if (draft.grid) setInvert(draft.grid, true)
    draft.devices.push(slotFor('Washer', originals, 'consumer'))
    draft.devices[2]!.decl.config.profile = 'batch'
    draft.devices = draft.devices.filter((d) => d.item !== 'Boiler')
    const plan = planDraft(draft, originals)
    const byItem = Object.fromEntries(plan.map((c) => [c.itemName, c]))
    expect(byItem.Grid?.viaFile).toBe(true)
    expect(byItem.Grid?.keys).toEqual([{ key: 'invert', to: true, kind: 'added' }])
    expect(byItem.Boiler?.kind).toBe('removed')
    expect(byItem.Washer?.kind).toBe('added')
    expect(byItem.Washer?.viaFile).toBe(false)
  })

  it('keeps the priorities the site has, continues after the last for a new device and numbers anew after a drag', () => {
    const draft = draftFromOriginals(originals)
    expect(assignPriorities(draft.devices, false, draft.loaded)).toEqual([30, 40])
    expect(assignPriorities(draft.devices, true, draft.loaded)).toEqual([10, 20])
    draft.devices.push(slotFor('Washer', originals, 'consumer'))
    expect(assignPriorities(draft.devices, false, draft.loaded)).toEqual([30, 40, 50])
  })

  it('leaves a device without a priority alone', () => {
    const bare = originalsFromItems([{ name: 'Sauna', metadata: { energy: { value: 'consumer', config: { profile: 'simple' } } } }])
    const draft = draftFromOriginals(bare)
    expect(assignPriorities(draft.devices, false, draft.loaded)).toEqual([undefined])
    expect(planDraft(draft, bare)).toEqual([])
  })

  it('starts a fresh declaration for an Item of another kind', () => {
    expect(slotFor('Boiler', originals, 'provider', 'pv').decl).toEqual({ value: 'provider', config: { role: 'pv' } })
    expect(slotFor('Sun', originals, 'provider', 'pv').decl.config.invert).toBe(true)
  })

  it('describes what the manager will do in plain parts', () => {
    const lines = summaryLines(draftFromOriginals(originals), { Ev: 'Car charger' })
    expect(lines.map((l) => l.key)).toEqual(['grid', 'pv', 'batteryControlled', 'device.controllable', 'device.simple'])
    expect(lines[3]?.params).toMatchObject({ position: 1, item: 'Car charger', min: '6 A', max: '16 A' })
  })

  it('words a setpoint device that is never stopped differently', () => {
    const draft = draftFromOriginals(originals)
    draft.devices.forEach((d) => {
      if (d.decl.config.profile === 'controllable') d.decl.config.belowMinimum = 'hold'
    })
    expect(summaryLines(draft).map((l) => l.key)).toContain('device.controllable.hold')
  })

  it('works out the phase budgets from the main fuse', () => {
    expect(phaseBudgetsFor(3, 25)).toBe('1:5750,2:5750,3:5750')
    expect(phaseBudgetsFor(1, 40, 240)).toBe('1:9600')
    expect(fuseFromBudgets('1:5750,2:5750,3:5750')).toEqual({ phases: 3, fuseAmps: 25 })
    expect(fuseFromBudgets('1:5750,2:4000')).toBeNull()
    expect(fuseFromBudgets('')).toBeNull()
  })

  it('edits the solar forecast source and keeps the other roles', () => {
    const sources = ['temperature=metno', 'solar-production=old']
    expect(solarForecastSource(sources)).toBe('old')
    expect(withSolarForecastSource(sources, 'solarforecast')).toEqual(['temperature=metno', 'solar-production=solarforecast'])
    expect(withSolarForecastSource('temperature=metno', '')).toEqual(['temperature=metno'])
  })

  it('suggests a profile for a new device from its type', () => {
    expect(deviceDefaults({ name: 'Pump', type: 'Switch' }).config).toEqual({ profile: 'simple' })
    expect(deviceDefaults({ name: 'Wallbox', type: 'Number:ElectricCurrent' }).config).toEqual({ profile: 'controllable' })
    expect(deviceDefaults({ name: 'Mode', type: 'String' }).config).toEqual({ profile: 'mode' })
    expect(deviceDefaults({ name: 'Meter', type: 'Number:Power', tags: ['Measurement'] }).config).toEqual({
      profile: 'simple',
      handsOff: true,
      measure: 'Meter'
    })
  })

  it('takes written declarations into the draft so they stop counting as changes', () => {
    const draft = draftFromOriginals(originals)
    draft.devices.push(slotFor('Washer', originals, 'consumer'))
    const written = new Map(originals)
    written.set('Washer', { value: 'consumer', config: { priority: 50 }, editable: true })
    expect(planDraft(draft, originals).map((c) => c.itemName)).toContain('Washer')
    commitDeclarations(draft, ['Washer'])
    expect(draft.devices[2]?.decl.config.priority).toBe(50)
    expect(planDraft(draft, written).map((c) => c.itemName)).not.toContain('Washer')
  })
})
