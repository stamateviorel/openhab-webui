import { describe, it, expect } from 'vitest'
import {
  captionChars,
  clampSource,
  deviceCapacity,
  consumerChip,
  groupDevices,
  truncate,
  flowDuration,
  involvedItems,
  layoutFlows,
  rowPositions,
  strokeWidth
} from './energy-flow'
import type { EnergyFlows, EnergyParticipant } from './energy-types'

const participants: EnergyParticipant[] = [
  { id: 'grid', type: 'provider', itemName: 'Grid_W', label: 'Grid W', role: 'grid', priority: 100 },
  { id: 'pv', type: 'provider', itemName: 'PV_W', label: 'PV W', role: 'pv', priority: 100 },
  { id: 'bat', type: 'provider', itemName: 'Bat_W', label: 'Bat W', role: 'battery', priority: 100, socItemName: 'Bat_SoC' },
  { id: 'heater', type: 'consumer', itemName: 'Heater', label: 'Boiler', measureItemName: 'Heater_W', priority: 100 },
  { id: 'car', type: 'consumer', itemName: 'Car', label: 'Car', priority: 100 }
]

function flows(partial: Partial<EnergyFlows>): EnergyFlows {
  return {
    timestamp: '',
    grid: -1500,
    pv: 4000,
    battery: 500,
    house: 3000,
    participants: [
      { id: 'heater', type: 'consumer', itemName: 'Heater_W', label: 'Heater W', watts: 2000, stale: false },
      { id: 'car', type: 'consumer', label: 'Car', stale: true }
    ],
    ...partial
  }
}

describe('flow geometry', () => {
  it('scales width and speed with power', () => {
    expect(strokeWidth(0, 5000)).toBe(2)
    expect(strokeWidth(5000, 5000)).toBe(9)
    expect(strokeWidth(9000, 5000)).toBe(9)
    expect(strokeWidth(1250, 5000)).toBeGreaterThan(strokeWidth(100, 5000))
    expect(flowDuration(5000, 5000)).toBeLessThan(flowDuration(500, 5000))
  })

  it('spreads a row evenly', () => {
    expect(rowPositions(0)).toEqual([])
    expect(rowPositions(1, 360)).toEqual([180])
    const three = rowPositions(3, 360)
    expect(three[1]).toBe(180)
    expect(three[0]).toBeLessThan(three[1]!)
  })

  it('points flows along the sign convention', () => {
    const layout = layoutFlows({ flows: flows({}), participants })
    const link = (id: string) => layout.links.find((l) => l.id === id)
    expect(link('pv')).toMatchObject({ from: 'pv', to: 'house', watts: 4000 })
    // grid is negative: import, so grid -> house
    expect(link('grid')).toMatchObject({ from: 'grid', to: 'house', watts: 1500 })
    // battery positive: charging, so house -> battery
    expect(link('battery')).toMatchObject({ from: 'house', to: 'battery', watts: 500 })
    expect(link('consumer:heater')).toMatchObject({ from: 'house', to: 'consumer:heater' })
  })

  it('reverses grid and battery when exporting and discharging', () => {
    const layout = layoutFlows({ flows: flows({ grid: 800, battery: -300 }), participants })
    expect(layout.links.find((l) => l.id === 'grid')).toMatchObject({ from: 'house', to: 'grid' })
    expect(layout.links.find((l) => l.id === 'battery')).toMatchObject({ from: 'battery', to: 'house' })
  })

  it('draws no line for an idle, stale or missing flow', () => {
    const layout = layoutFlows({ flows: flows({ grid: 4, battery: null }), participants })
    expect(layout.links.find((l) => l.id === 'grid')).toBeUndefined()
    expect(layout.links.find((l) => l.id === 'battery')).toBeUndefined()
    expect(layout.links.find((l) => l.id === 'consumer:car')).toBeUndefined()
    expect(layout.others.find((o) => o.id === 'car')?.stale).toBe(true)
  })

  it('only has nodes for the roles the site declares', () => {
    const layout = layoutFlows({ flows: flows({}), participants: participants.filter((p) => p.role === 'grid') })
    expect(layout.nodes.map((n) => n.id)).toEqual(['house', 'grid'])
  })

  it('labels consumers from the item label and takes the SoC from the flows', () => {
    const layout = layoutFlows({
      flows: flows({ participants: [{ id: 'bat', type: 'provider', label: 'Bat W', role: 'battery', watts: 500, soc: 64, stale: false }] }),
      participants
    })
    expect(layout.others.find((o) => o.id === 'heater')?.label).toBe('Boiler')
    expect(layout.others.find((o) => o.id === 'car')?.label).toBe('Car')
    expect(layout.nodes.find((n) => n.id === 'battery')?.soc).toBe(64)
  })

  it('keeps the devices in one row under a bus, however many there are', () => {
    const { many, state } = twelve()
    const layout = layoutFlows({ flows: state, participants: many, width: 520 })
    const devices = layout.nodes.filter((n) => n.kind === 'consumer' || n.kind === 'other')
    expect(new Set(devices.map((n) => n.y)).size).toBe(1)
    expect(devices.filter((n) => n.kind === 'consumer')).toHaveLength(6)
    expect(layout.nodes.find((n) => n.kind === 'other')?.count).toBe(6)
    expect(layout.others).toHaveLength(6)
    expect(layout.bus?.length).toBeGreaterThan(1)
    // every drop is a vertical line straight down from the bus: none can cross another
    for (const link of layout.links.filter((l) => l.id.startsWith('consumer:'))) expect(link.path).toMatch(/^M [\d.]+ [\d.]+ V [\d.]+$/)
  })

  it('shows fewer, smaller bubbles on a phone', () => {
    const { many, state } = twelve()
    const wide = layoutFlows({ flows: state, participants: many, width: 520 })
    const phone = layoutFlows({ flows: state, participants: many, width: 358 })
    expect(phone.nodes.filter((n) => n.kind === 'consumer')).toHaveLength(4)
    expect(phone.nodes.find((n) => n.kind === 'other')?.count).toBe(8)
    const radius = (l: typeof wide) => l.nodes.find((n) => n.kind === 'consumer')!.r
    expect(radius(phone)).toBeLessThan(radius(wide))
    const xs = phone.nodes.filter((n) => n.kind === 'consumer' || n.kind === 'other').map((n) => n.x)
    expect(Math.min(...xs) - radius(phone)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...xs) + radius(phone)).toBeLessThanOrEqual(358)
  })

  it('draws no line for the idle devices and no bubble when nothing is folded', () => {
    const { many } = twelve()
    const idle: EnergyFlows = { timestamp: '', pv: 0, grid: 0, battery: 0, house: 0, participants: [] }
    const layout = layoutFlows({ flows: idle, participants: many.slice(0, 2) })
    expect(layout.nodes.filter((n) => n.kind === 'consumer')).toHaveLength(0)
    expect(layout.nodes.find((n) => n.kind === 'other')?.count).toBe(2)
    expect(layout.links).toHaveLength(0)
    expect(layout.bus).toBeNull()
    const few = layoutFlows({
      flows: { ...idle, participants: [{ id: 'c0', type: 'consumer', label: 'C0', watts: 500, stale: false }] },
      participants: many.slice(0, 1)
    })
    expect(few.nodes.find((n) => n.kind === 'other')).toBeUndefined()
    expect(few.links.map((l) => l.id)).toEqual(['consumer:c0'])
  })

  it('shows a source that reads below zero as zero', () => {
    const layout = layoutFlows({ flows: flows({ pv: -29 }), participants })
    expect(layout.nodes.find((n) => n.id === 'pv')?.watts).toBe(0)
    expect(layout.links.find((l) => l.id === 'pv')).toBeUndefined()
    expect(layout.nodes.find((n) => n.id === 'grid')?.watts).toBe(-1500)
    expect(clampSource(-29)).toBe(0)
    expect(clampSource(null)).toBeNull()
  })

  it('lists the items whose state matters', () => {
    expect(involvedItems(participants).sort()).toEqual(['Bat_SoC', 'Bat_W', 'Grid_W', 'Heater_W', 'PV_W'])
  })
})

describe('captions and chips', () => {
  it('truncates with an ellipsis', () => {
    expect(truncate('Washing machine', 8)).toBe('Washing…')
    expect(truncate('Boiler', 8)).toBe('Boiler')
    expect(captionChars(100)).toBeGreaterThan(10)
  })
  it('says the state in a word', () => {
    expect(consumerChip('ON')).toBe('On')
    expect(consumerChip('OFF')).toBe('Off')
    expect(consumerChip('BOOST', 'mode')).toBe('Boost')
    expect(consumerChip('16 A')).toBe('16 A')
    expect(consumerChip('NULL')).toBe('')
  })
})

function twelve() {
  const watts = [0, 2300, 0, 0, 3600, 55, 0, 1200, 7, 400, 0, 900]
  const many: EnergyParticipant[] = watts.map((_, i) => ({
    id: `c${i}`,
    type: 'consumer',
    itemName: `C${i}`,
    label: `Device ${i}`,
    priority: 1
  }))
  const state: EnergyFlows = {
    timestamp: '',
    pv: 100,
    grid: -5000,
    battery: 0,
    house: 8000,
    participants: watts.map((w, i) => ({ id: `c${i}`, type: 'consumer', label: `Device ${i}`, watts: w, stale: false }))
  }
  return { many, state }
}

describe('grouping devices', () => {
  it('fits 4 devices on a phone and 6 on a desktop', () => {
    expect(deviceCapacity(358)).toBe(4)
    expect(deviceCapacity(446)).toBe(5)
    expect(deviceCapacity(520)).toBe(6)
    expect(deviceCapacity(640)).toBe(6)
    expect(deviceCapacity(280)).toBe(3)
  })
  const dev = (id: string, value: number | null) => ({ id, label: id, value })
  it('keeps the strongest devices above the threshold and folds the rest', () => {
    const groups = groupDevices([dev('a', 5), dev('b', 300), dev('c', 0), dev('d', 900), dev('e', 11), dev('f', null)], 2)
    expect(groups.shown.map((d) => d.id)).toEqual(['d', 'b'])
    expect(groups.others.map((d) => d.id)).toEqual(['e', 'a', 'c', 'f'])
    expect(groups.otherValue).toBe(16)
  })
  it('treats exactly the threshold as idle and ignores negative readings', () => {
    const groups = groupDevices([dev('a', 10), dev('b', -50), dev('c', 11)], 6)
    expect(groups.shown.map((d) => d.id)).toEqual(['c'])
    expect(groups.otherValue).toBe(10)
  })
  it('breaks ties by name and folds everything when the limit is zero', () => {
    expect(groupDevices([dev('b', 100), dev('a', 100)], 2).shown.map((d) => d.id)).toEqual(['a', 'b'])
    expect(groupDevices([dev('a', 100)], 0).others).toHaveLength(1)
  })
  it('uses watt-hours the same way for a period', () => {
    const layout = layoutFlows({
      flows: {
        timestamp: '',
        pv: 9000,
        grid: -2000,
        battery: null,
        house: 11000,
        participants: [
          { id: 'c0', type: 'consumer', label: 'A', watts: 4200, stale: false },
          { id: 'c1', type: 'consumer', label: 'B', watts: 3, stale: false }
        ]
      },
      participants: [
        { id: 'c0', type: 'consumer', itemName: '', label: 'A', priority: 0 },
        { id: 'c1', type: 'consumer', itemName: '', label: 'B', priority: 0 }
      ]
    })
    expect(layout.nodes.filter((n) => n.kind === 'consumer').map((n) => n.label)).toEqual(['A'])
    expect(layout.others.map((o) => o.label)).toEqual(['B'])
  })
})
