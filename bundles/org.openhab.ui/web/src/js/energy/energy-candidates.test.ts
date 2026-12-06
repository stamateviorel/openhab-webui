import { describe, it, expect } from 'vitest'
import { rankItemsForRole, scoreCandidate, suggestCandidates, usedItemNames } from './energy-candidates'
import type { EnergyParticipant } from './energy-types'

const sem = (value: string) => ({ semantics: { value } })

describe('energy candidates', () => {
  it('collects every item a participant references', () => {
    const used = usedItemNames([
      { id: 'a', type: 'consumer', itemName: 'A', controlItemName: 'A_ctl', measureItemName: 'A_W', priority: 1 },
      { id: 'b', type: 'provider', itemName: 'B', socItemName: 'B_soc', priority: 1 }
    ] as EnergyParticipant[])
    expect([...used].sort()).toEqual(['A', 'A_W', 'A_ctl', 'B', 'B_soc'])
  })

  it('ranks power measurements and switches, skips what is declared', () => {
    const items = [
      { name: 'Light', label: 'Light', type: 'Switch', tags: ['Point', 'Switch'], metadata: sem('Point_Control_Switch') },
      {
        name: 'Meter',
        label: 'Meter',
        type: 'Number:Power',
        tags: ['Point', 'Measurement', 'Power'],
        metadata: sem('Point_Measurement_Power')
      },
      { name: 'Done', type: 'Switch', tags: ['Point', 'Switch'], metadata: { energy: { value: 'consumer' } } },
      { name: 'Used', type: 'Switch', tags: ['Point', 'Switch'] },
      { name: 'Name', type: 'String', tags: ['Point'] }
    ]
    const result = suggestCandidates(items, [{ id: 'u', type: 'consumer', itemName: 'Used', priority: 1 }])
    expect(result.map((c) => c.item.name)).toEqual(['Meter', 'Light'])
    expect(result[0]!.suggestedKind).toBe('provider')
    expect(result[1]!.suggestedKind).toBe('consumer')
  })

  it('suggests a typed power quantity even without semantic tags', () => {
    expect(scoreCandidate({ name: 'X', type: 'Number:Power' }, new Set())?.suggestedKind).toBe('provider')
    expect(scoreCandidate({ name: 'X', type: 'Number' }, new Set())).toBeNull()
  })

  it('ranks the Items for a role by type, tags and name, and leaves out non-numbers and excluded Items', () => {
    const items = [
      { name: 'Lamp', type: 'Switch' },
      { name: 'Temperature', label: 'Outside', type: 'Number:Temperature' },
      { name: 'House_Meter', label: 'Grid meter', type: 'Number:Power', tags: ['Measurement', 'Power'] },
      { name: 'Roof', label: 'Solar roof', type: 'Number:Power', tags: ['Measurement', 'Power'] },
      { name: 'Taken', label: 'Grid', type: 'Number:Power' }
    ]
    const grid = rankItemsForRole(items, 'grid', ['Taken'])
    expect(grid.map((r) => r.item.name)).toEqual(['House_Meter', 'Roof', 'Temperature'])
    expect(rankItemsForRole(items, 'pv')[0]?.item.name).toBe('Roof')
    expect(rankItemsForRole(items, 'any').map((r) => r.item.name)).toContain('Lamp')
  })

  it('does not suggest energy counters, and not the Items the participants use as a meter', () => {
    expect(scoreCandidate({ name: 'Total', type: 'Number:Energy', tags: ['Measurement', 'Energy'] }, new Set())).toBeNull()
    const used = usedItemNames([
      { id: 'g', type: 'provider', itemName: 'G', meterItemName: 'G_in', returnMeterItemName: 'G_out', priority: 1 }
    ] as EnergyParticipant[])
    expect([...used].sort()).toEqual(['G', 'G_in', 'G_out'])
  })

  it('ranks energy counters first for the meter role', () => {
    const items = [
      { name: 'Grid_Power', type: 'Number:Power' },
      { name: 'Grid_Import_Total', label: 'Grid import', type: 'Number:Energy' }
    ]
    expect(rankItemsForRole(items, 'meter')[0]?.item.name).toBe('Grid_Import_Total')
  })
})
