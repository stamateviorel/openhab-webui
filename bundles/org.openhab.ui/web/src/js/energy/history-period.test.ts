import { describe, expect, it } from 'vitest'

import { containsNow, historyQuery, isoWeek, periodRange, shiftAnchor, startOfWeek, toIsoOffset } from './history-period'

describe('periodRange', () => {
  it('spans a day, a week from Monday, a month and a year', () => {
    const anchor = new Date(2026, 11, 4, 15, 30) // a Friday
    const day = periodRange('day', anchor)
    expect(day.from).toEqual(new Date(2026, 11, 4))
    expect(day.to).toEqual(new Date(2026, 11, 5))
    expect(day.interval).toBe('hour')
    const week = periodRange('week', anchor)
    expect(week.from).toEqual(new Date(2026, 10, 30))
    expect(week.to).toEqual(new Date(2026, 11, 7))
    expect(week.interval).toBe('day')
    expect(periodRange('month', anchor).to).toEqual(new Date(2027, 0, 1))
    expect(periodRange('year', anchor).from).toEqual(new Date(2026, 0, 1))
    expect(periodRange('year', anchor).interval).toBe('month')
  })

  it('starts the week on the given weekday', () => {
    expect(startOfWeek(new Date(2026, 11, 4), 0)).toEqual(new Date(2026, 10, 29))
    // a Sunday still belongs to the week that began on Monday
    expect(startOfWeek(new Date(2026, 11, 6), 1)).toEqual(new Date(2026, 10, 30))
  })

  it('keeps local midnight across a DST change', () => {
    const range = periodRange('week', new Date(2026, 9, 28)) // the week of the autumn change in Europe
    expect(range.from.getHours()).toBe(0)
    expect(range.to.getHours()).toBe(0)
    expect(range.to.getDate()).toBe(new Date(2026, 10, 2).getDate())
  })
})

describe('shiftAnchor', () => {
  it('steps by calendar periods without overflowing a short month', () => {
    expect(shiftAnchor('day', new Date(2026, 11, 31), 1)).toEqual(new Date(2027, 0, 1))
    expect(shiftAnchor('week', new Date(2026, 11, 4), -1)).toEqual(new Date(2026, 10, 27))
    expect(shiftAnchor('month', new Date(2026, 0, 31), 1)).toEqual(new Date(2026, 1, 1))
    expect(shiftAnchor('year', new Date(2026, 5, 15), -1)).toEqual(new Date(2025, 0, 1))
  })
})

describe('query', () => {
  it('encodes the offset of the range', () => {
    const range = periodRange('day', new Date(2026, 11, 4))
    const query = historyQuery(range, 'influx db')
    expect(query).toContain('interval=hour')
    expect(query).toContain('serviceId=influx%20db')
    expect(query).not.toContain('+')
    expect(decodeURIComponent(query.split('&')[0].slice(5))).toBe(toIsoOffset(range.from))
  })

  it('writes the offset of the local zone', () => {
    expect(toIsoOffset(new Date(2026, 11, 4, 9, 5, 7))).toMatch(/^2026-12-04T09:05:07[+-]\d\d:\d\d$/)
  })
})

describe('containsNow / isoWeek', () => {
  it('knows the current period', () => {
    const range = periodRange('month', new Date(2026, 11, 4))
    expect(containsNow(range, new Date(2026, 11, 31, 23, 59))).toBe(true)
    expect(containsNow(range, new Date(2027, 0, 1))).toBe(false)
  })

  it('numbers ISO weeks across the year change', () => {
    expect(isoWeek(new Date(2026, 11, 4))).toEqual({ year: 2026, week: 49 })
    expect(isoWeek(new Date(2027, 0, 1))).toEqual({ year: 2026, week: 53 })
  })
})
