import { describe, it, expect } from 'vitest'
import { cfgLines, compactConfig, itemsFile, itemsMetadata, itemsSnippet, itemsValue } from './energy-files'

describe('energy file generators', () => {
  it('writes belowMinimum of a setpoint consumer into the metadata braces', () => {
    expect(itemsMetadata({ value: 'consumer', config: { profile: 'controllable', min: '6 A', max: '16 A', belowMinimum: 'hold' } })).toBe(
      'energy="consumer"[profile="controllable", min="6 A", max="16 A", belowMinimum="hold"]'
    )
  })

  it('writes values the way .items does', () => {
    expect(itemsValue('6 A')).toBe('"6 A"')
    expect(itemsValue(40)).toBe('40')
    expect(itemsValue(true)).toBe('true')
    expect(itemsValue('say "hi"')).toBe('"say \\"hi\\""')
    expect(itemsValue(['1', '2'])).toBe('"1,2"')
  })

  it('writes the energy counters of a provider like any other Item key', () => {
    expect(
      itemsMetadata({ value: 'provider', config: { role: 'grid', meter: 'Grid_Import_Total', returnMeter: 'Grid_Export_Total' } })
    ).toBe('energy="provider"[role="grid", meter="Grid_Import_Total", returnMeter="Grid_Export_Total"]')
  })

  it('writes metadata with the role or profile first and skips empty keys', () => {
    expect(
      itemsMetadata({
        value: 'consumer',
        config: { min: '6 A', max: '16 A', measure: '', priority: 30, profile: 'controllable', handsOff: false }
      })
    ).toBe('energy="consumer"[profile="controllable", min="6 A", max="16 A", priority=30, handsOff=false]')
    expect(itemsMetadata({ value: 'provider', config: {} })).toBe('energy="provider"')
  })

  it('builds a snippet per item', () => {
    const entry = {
      name: 'Grid_Power',
      type: 'Number:Power',
      label: 'Grid power',
      declaration: { value: 'provider', config: { role: 'grid', invert: true } }
    }
    expect(itemsSnippet(entry)).toBe(
      '// Number:Power Grid_Power (Grid power): add to the Item\'s metadata braces\n{ energy="provider"[role="grid", invert=true] }'
    )
    expect(itemsFile([entry, { name: 'B', declaration: { value: 'consumer', config: { profile: 'simple' } } }])).toContain('\n\n// B:')
  })

  it('writes cfg lines sorted, with lists comma separated and nothing for empty values', () => {
    expect(
      cfgLines('org.openhab.core.energy', {
        shadow: false,
        budget: 9200,
        phaseBudgets: '1:5750,2:5750',
        empty: '',
        none: null,
        list: ['a', 'b'],
        noList: []
      })
    ).toEqual([
      'org.openhab.core.energy:budget=9200',
      'org.openhab.core.energy:list=a,b',
      'org.openhab.core.energy:phaseBudgets=1:5750,2:5750',
      'org.openhab.core.energy:shadow=false'
    ])
  })

  it('drops the keys without a value from a configuration', () => {
    expect(compactConfig({ a: '1', b: '', c: null, d: [], e: false, f: 0 })).toEqual({ a: '1', e: false, f: 0 })
  })
})
