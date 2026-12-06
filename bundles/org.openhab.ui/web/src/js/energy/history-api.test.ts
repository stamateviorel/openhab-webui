import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import api from '@/js/openhab/api'

import { clearHistoryCache, getEnergyHistory, watchEnergyHistory } from './history-api'
import { periodRange } from './history-period'

vi.mock('@/js/openhab/api', () => ({ default: { getJson: vi.fn() } }))

const getJson = api.getJson as unknown as ReturnType<typeof vi.fn>

describe('history requests', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 4, 12, 0))
    getJson.mockReset()
    getJson.mockResolvedValue({ buckets: [] })
    clearHistoryCache()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('shares one request between cards of the same range', async () => {
    const range = periodRange('day', new Date())
    await Promise.all([1, 2, 3, 4, 5].map(async () => getEnergyHistory(range)))
    expect(getJson).toHaveBeenCalledTimes(1)
  })

  it('lets a forced read reuse an answer that is a few seconds old, not an older one', async () => {
    const range = periodRange('day', new Date())
    await getEnergyHistory(range)
    vi.advanceTimersByTime(2000)
    await getEnergyHistory(range, undefined, true)
    expect(getJson).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(6000)
    await getEnergyHistory(range, undefined, true)
    expect(getJson).toHaveBeenCalledTimes(2)
  })

  it('asks once per refresh for any number of watching cards', async () => {
    const range = periodRange('day', new Date())
    const listeners = [1, 2, 3, 4].map(() => vi.fn())
    const stops = listeners.map((listener) => watchEnergyHistory(range, undefined, listener))
    await vi.advanceTimersByTimeAsync(60000)
    expect(getJson).toHaveBeenCalledTimes(1)
    listeners.forEach((listener) => expect(listener).toHaveBeenCalledTimes(1))
    stops.forEach((stop) => stop())
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps the cache bounded', async () => {
    for (let day = 1; day <= 40; day++) await getEnergyHistory(periodRange('day', new Date(2026, 5, day)))
    getJson.mockClear()
    await getEnergyHistory(periodRange('day', new Date(2026, 5, 1)))
    expect(getJson).toHaveBeenCalledTimes(1)
  })
})
