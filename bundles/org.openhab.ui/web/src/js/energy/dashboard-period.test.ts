import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { acquireClock, releaseClock, resetShared, setSharedKind, sharedAnchor, sharedPeriod, shiftShared } from './dashboard-period'

describe('shared period', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 4, 23, 58))
    setSharedKind('day')
    resetShared()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('rolls over to the next day at midnight while following', () => {
    acquireClock()
    expect(new Date(sharedAnchor()).getDate()).toBe(4)
    vi.advanceTimersByTime(3 * 60000)
    expect(new Date(sharedAnchor()).getDate()).toBe(5)
    expect(sharedPeriod.following).toBe(true)
    releaseClock()
  })

  it('stays where the user went after previous or next', () => {
    acquireClock()
    shiftShared(-1)
    expect(sharedPeriod.following).toBe(false)
    const chosen = sharedAnchor()
    vi.advanceTimersByTime(3 * 60000)
    expect(sharedAnchor()).toBe(chosen)
    expect(new Date(chosen).getDate()).toBe(3)
    releaseClock()
  })

  it('follows again when the user comes back to today', () => {
    shiftShared(-1)
    shiftShared(1)
    expect(sharedPeriod.following).toBe(true)
  })

  it('stops the ticker with the last view', () => {
    acquireClock()
    acquireClock()
    releaseClock()
    expect(vi.getTimerCount()).toBe(1)
    releaseClock()
    expect(vi.getTimerCount()).toBe(0)
  })
})
