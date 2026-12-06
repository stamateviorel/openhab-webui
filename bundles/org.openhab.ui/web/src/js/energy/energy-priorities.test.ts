import { describe, it, expect } from 'vitest'
import { moveElement, orderByPriority, prioritiesForOrder } from './energy-priorities'

describe('energy priorities', () => {
  it('numbers the list in steps of ten, served first', () => {
    expect(prioritiesForOrder(['ev', 'boiler', 'pool'])).toEqual({ ev: 10, boiler: 20, pool: 30 })
    expect(prioritiesForOrder([])).toEqual({})
  })

  it('orders by priority and keeps ties and missing values in place', () => {
    const sorted = orderByPriority([
      { name: 'a', priority: 60 },
      { name: 'b', priority: undefined },
      { name: 'c', priority: '20' },
      { name: 'd', priority: 100 },
      { name: 'e', priority: 'x' }
    ])
    expect(sorted.map((e) => e.name)).toEqual(['c', 'a', 'b', 'd', 'e'])
  })

  it('moves an element without touching the original', () => {
    const list = ['a', 'b', 'c']
    expect(moveElement(list, 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveElement(list, 2, 0)).toEqual(['c', 'a', 'b'])
    expect(moveElement(list, 5, 0)).toEqual(['a', 'b', 'c'])
    expect(list).toEqual(['a', 'b', 'c'])
  })
})
