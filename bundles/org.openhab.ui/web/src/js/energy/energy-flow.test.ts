import { describe, it, expect } from 'vitest'
import { captionChars, consumerChip, truncate, flowDuration, involvedItems, layoutFlows, rowPositions, strokeWidth } from './energy-flow'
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
    expect(layout.nodes.find((n) => n.id === 'consumer:car')?.stale).toBe(true)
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
    expect(layout.nodes.find((n) => n.id === 'consumer:heater')?.label).toBe('Boiler')
    expect(layout.nodes.find((n) => n.id === 'consumer:car')?.label).toBe('Car')
    expect(layout.nodes.find((n) => n.id === 'battery')?.soc).toBe(64)
  })

  it('wraps many consumers into rows', () => {
    const many: EnergyParticipant[] = Array.from({ length: 6 }, (_, i) => ({
      id: `c${i}`,
      type: 'consumer',
      itemName: `C${i}`,
      label: `C${i}`,
      priority: 1
    }))
    const layout = layoutFlows({ flows: null, participants: many })
    const ys = new Set(layout.nodes.filter((n) => n.kind === 'consumer').map((n) => n.y))
    expect(ys.size).toBe(2)
    expect(layout.height).toBeGreaterThan(300)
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
  it('fits more consumers per row on a wide drawing', () => {
    const many: EnergyParticipant[] = Array.from({ length: 6 }, (_, i) => ({
      id: `c${i}`,
      type: 'consumer',
      itemName: `C${i}`,
      label: `C${i}`,
      priority: 1
    }))
    const wide = layoutFlows({ flows: null, participants: many, width: 700 })
    expect(new Set(wide.nodes.map((n) => n.y)).size).toBe(2)
    expect(wide.width).toBe(700)
  })
})
