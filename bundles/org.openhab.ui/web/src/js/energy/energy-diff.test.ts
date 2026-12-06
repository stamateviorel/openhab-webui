import { describe, it, expect } from 'vitest'
import { applyChanges, diffConfig, diffMetadata, diffService, planMetadata, sameValue, serviceUpdate } from './energy-diff'

const consumer = (config: Record<string, string | number | boolean>) => ({ value: 'consumer', config })

describe('energy change diff', () => {
  it('treats 40 and "40" as the same value', () => {
    expect(sameValue(40, '40')).toBe(true)
    expect(sameValue(['a', 'b'], 'a,b')).toBe(true)
    expect(sameValue('6 A', '6A')).toBe(false)
    expect(sameValue('9000.0', 9000)).toBe(true)
    expect(sameValue('', 0)).toBe(false)
  })

  it('lists added, changed and removed keys and ignores empty values', () => {
    expect(diffConfig({ a: '1', b: '2', c: '', d: 'x' }, { a: '1', b: '3', c: 'new', e: '' })).toEqual([
      { key: 'b', from: '2', to: '3', kind: 'changed' },
      { key: 'c', to: 'new', kind: 'added' },
      { key: 'd', from: 'x', kind: 'removed' }
    ])
  })

  it('reports an added, a removed and a changed declaration, and nothing for an unchanged one', () => {
    const added = diffMetadata('A', undefined, consumer({ profile: 'simple' }))
    expect(added?.kind).toBe('added')
    expect(added?.keys).toEqual([{ key: 'profile', to: 'simple', kind: 'added' }])
    expect(diffMetadata('A', consumer({ profile: 'simple' }), null)?.kind).toBe('removed')
    const changed = diffMetadata('A', consumer({ profile: 'simple', priority: 10 }), consumer({ profile: 'simple', priority: '20' }))
    expect(changed?.kind).toBe('changed')
    expect(changed?.keys).toEqual([{ key: 'priority', from: 10, to: '20', kind: 'changed' }])
    expect(diffMetadata('A', consumer({ profile: 'simple' }), consumer({ profile: 'simple' }))).toBeNull()
    expect(diffMetadata('A', null, null)).toBeNull()
  })

  it('reports a changed kind even when the keys stay the same', () => {
    const change = diffMetadata('A', { value: 'provider', config: { role: 'pv' } }, { value: 'consumer', config: { role: 'pv' } })
    expect(change?.valueChange).toEqual({ from: 'provider', to: 'consumer' })
  })

  it('plans only the Items the wizard decided on, sorted by name', () => {
    const before = new Map([
      ['Gone', consumer({ profile: 'simple' })],
      ['Kept', consumer({ profile: 'simple' })],
      ['Untouched', consumer({ profile: 'batch' })]
    ])
    const after = new Map<string, ReturnType<typeof consumer> | null>([
      ['Kept', consumer({ profile: 'simple' })],
      ['Gone', null],
      ['New', consumer({ profile: 'simple' })]
    ])
    expect(planMetadata(before, after).map((c) => [c.itemName, c.kind])).toEqual([
      ['Gone', 'removed'],
      ['New', 'added']
    ])
  })

  it('diffs a service configuration', () => {
    expect(diffService('s', { shadow: true }, { shadow: true })).toBeNull()
    expect(diffService('s', { shadow: true }, { shadow: false })?.keys).toEqual([{ key: 'shadow', from: true, to: false, kind: 'changed' }])
  })

  it('sends only the changed service keys, a removed one as an explicit null', () => {
    expect(serviceUpdate({ budget: 9000, phaseBudgets: '1:5750', empty: '' }, { budget: 9000, shadow: false })).toEqual({
      shadow: false,
      phaseBudgets: null
    })
    expect(serviceUpdate(undefined, {})).toEqual({})
  })

  it('leaves out what the service already has right now', () => {
    const before = { shadow: true, budget: 9000, mode: 'a' }
    const after = { shadow: false, budget: 9000 }
    // somebody else already switched shadow off and removed the mode
    expect(serviceUpdate(before, after, { shadow: false, budget: 9000 })).toEqual({})
    expect(serviceUpdate(before, after, { shadow: true, budget: 9000, mode: 'a' })).toEqual({ shadow: false, mode: null })
  })

  it('does not null a key the service stores as an empty string, and overwrites it when a value is set', () => {
    expect(serviceUpdate({ mode: 'a' }, {}, { mode: '' })).toEqual({})
    expect(serviceUpdate({ mode: '' }, { mode: 'b' }, { mode: '' })).toEqual({ mode: 'b' })
  })

  it('applies key changes to a fresh configuration without touching the other keys', () => {
    const changes = diffConfig({ a: '1', b: '2' }, { a: '1', b: '3', c: 'x' })
    expect(applyChanges({ a: '1', b: '2', other: 'kept' }, changes)).toEqual({ a: '1', b: '3', c: 'x', other: 'kept' })
    expect(applyChanges({ b: '2', z: '9' }, diffConfig({ b: '2' }, {}))).toEqual({ z: '9' })
  })
})
