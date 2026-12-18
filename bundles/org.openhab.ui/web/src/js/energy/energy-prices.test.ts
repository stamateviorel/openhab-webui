import { describe, expect, it } from 'vitest'

import { cfgLines } from './energy-files'
import { serviceUpdate } from './energy-diff'
import { dayNightOf, feedInMode, importMode, isTimeOfDay, setDayNight, setFeedInMode, setImportMode, syncComponents } from './energy-prices'
import { priceSentences } from './energy-setup-plain'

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

describe('day and night price', () => {
  it('writes a night price with a day window and reads it back', () => {
    const config: Record<string, unknown> = { currency: 'EUR' }
    setDayNight(config as never, { night: 0.22, day: 0.31, from: '07:00', to: '22:00' })
    expect(config).toEqual({ currency: 'EUR', fixedPrice: 0.22, tariffPeriods: ['day;;;07:00;22:00;0.09'] })
    expect(dayNightOf(config as never)).toEqual({ night: 0.22, day: 0.31, from: '07:00', to: '22:00' })
    expect(importMode(config as never)).toBe('daynight')
    expect(priceSentences(config as never)[0]).toEqual({
      key: 'price.buy.daynight',
      params: { day: '€0.31', night: '€0.22', from: '07:00', to: '22:00' }
    })
  })

  it('leaves tariff windows it did not write alone', () => {
    const config = { fixedPrice: 0.2, tariffPeriods: ['winter-day;DEC/JAN/FEB;MON/TUE;07:00;22:00;0.06'] }
    expect(dayNightOf(config)).toBeNull()
    expect(importMode(config)).toBe('fixed')
    setImportMode(config, {}, 'fixed')
    expect(config.tariffPeriods).toHaveLength(1)
  })

  it('drops its own window when the price becomes flat or comes from an Item', () => {
    const config: Record<string, unknown> = {}
    setImportMode(config as never, {}, 'daynight')
    expect(config.tariffPeriods).toEqual(['day;;;07:00;22:00;0'])
    setImportMode(config as never, {}, 'fixed')
    expect(config.tariffPeriods).toBeUndefined()
    setDayNight(config as never, { night: 0.2, day: 0.3, from: '07:00', to: '22:00' })
    setImportMode(config as never, {}, 'item')
    expect(config).toEqual({ role: 'consumption' })
  })

  it('checks a time of day', () => {
    expect(isTimeOfDay('07:00')).toBe(true)
    expect(isTimeOfDay('7:30')).toBe(true)
    expect(isTimeOfDay('24:00')).toBe(false)
    expect(isTimeOfDay('7h')).toBe(false)
  })
})
