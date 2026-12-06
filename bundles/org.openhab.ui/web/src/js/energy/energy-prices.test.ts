import { describe, expect, it } from 'vitest'

import { cfgLines } from './energy-files'
import { serviceUpdate } from './energy-diff'
import { feedInMode, importMode, setFeedInMode, setImportMode, syncComponents } from './energy-prices'

describe('energy price choices', () => {
  it('reads the choices from the configuration', () => {
    expect(importMode({ fixedPrice: 0.3 })).toBe('fixed')
    expect(importMode({ item: 'Spot' })).toBe('item')
    expect(feedInMode({})).toBe('none')
    expect(feedInMode({ feedInFixedPrice: 0.05 })).toBe('fixed')
    expect(feedInMode({ feedInItem: 'Back' })).toBe('item')
  })

  it('removes the Item keys of a flat import price and the components', () => {
    const before = { item: 'Spot', role: 'spot', marketZone: 'Europe/Brussels', vatPercent: 6, currency: 'EUR' }
    const after = { ...before, fixedPrice: 0.3 }
    const price = { components: ['spot'] }
    setImportMode(after, price, 'fixed')
    expect(after).toEqual({ currency: 'EUR', fixedPrice: 0.3 })
    expect(price).toEqual({})
    expect(serviceUpdate(before, after)).toEqual({
      fixedPrice: 0.3,
      item: null,
      role: null,
      marketZone: null,
      vatPercent: null
    })
  })

  it('removes the flat import price when an Item is chosen and makes it the complete price', () => {
    const source = { fixedPrice: 0.3, item: 'Spot', currency: 'EUR' }
    const price = {}
    setImportMode(source, price, 'item')
    expect(source).toEqual({ item: 'Spot', role: 'consumption', currency: 'EUR' })
    expect(price).toEqual({})
  })

  it('asks for components only for a role that is one of them', () => {
    const price: Record<string, unknown> = {}
    syncComponents({ item: 'Spot', role: 'gridTariff' }, price)
    expect(price.components).toEqual(['gridTariff'])
    const kept = { components: ['spot', 'taxesAndFees'] }
    syncComponents({ item: 'Spot', role: 'gridTariff' }, kept)
    expect(kept.components).toEqual(['spot', 'taxesAndFees'])
    const none: Record<string, unknown> = {}
    syncComponents({ item: 'Spot', role: 'consumption' }, none)
    expect(none).toEqual({})
  })

  it('clears the feed-in keys of the option not chosen', () => {
    const source = { feedInFixedPrice: 0.05, feedInItem: 'Back', feedInVatPercent: 6, feedInScale: 0.9 }
    setFeedInMode(source, 'fixed')
    expect(source).toEqual({ feedInFixedPrice: 0.05 })
    const second = { feedInFixedPrice: 0.05, feedInItem: 'Back', feedInFixedFee: -0.01 }
    setFeedInMode(second, 'item')
    expect(second).toEqual({ feedInItem: 'Back', feedInFixedFee: -0.01 })
    setFeedInMode(second, 'none')
    expect(second).toEqual({})
  })

  it('writes the flat prices into a file the way the service reads them', () => {
    expect(cfgLines('org.openhab.core.energy.price', { fixedPrice: 0.3, feedInFixedPrice: 0.05, currency: 'EUR' })).toEqual([
      'org.openhab.core.energy.price:currency=EUR',
      'org.openhab.core.energy.price:feedInFixedPrice=0.05',
      'org.openhab.core.energy.price:fixedPrice=0.3'
    ])
  })
})
