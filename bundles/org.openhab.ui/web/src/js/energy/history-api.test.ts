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

  it('reads a week every five minutes and a year every quarter of an hour', async () => {
    const week = periodRange('week', new Date())
    const stopWeek = watchEnergyHistory(week, undefined, vi.fn())
    await vi.advanceTimersByTimeAsync(299000)
    expect(getJson).toHaveBeenCalledTimes(0)
    await vi.advanceTimersByTimeAsync(1000)
    expect(getJson).toHaveBeenCalledTimes(1)
    stopWeek()
    getJson.mockClear()
    const year = periodRange('year', new Date())
    const stopYear = watchEnergyHistory(year, undefined, vi.fn())
    await vi.advanceTimersByTimeAsync(899000)
    expect(getJson).toHaveBeenCalledTimes(0)
    await vi.advanceTimersByTimeAsync(1000)
    expect(getJson).toHaveBeenCalledTimes(1)
    stopYear()
  })

  it('reads every 30 s while the answer is incomplete, then settles to the pace of the period', async () => {
    getJson.mockResolvedValue({ buckets: [], incomplete: true })
    const range = periodRange('year', new Date())
    // the first answer is read by whoever loads the period; the watch notices it is incomplete
    await getEnergyHistory(range)
    const stop = watchEnergyHistory(range, undefined, vi.fn())
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(30000)
    await vi.advanceTimersByTimeAsync(30000)
    expect(getJson.mock.calls.length).toBeGreaterThanOrEqual(2)
    getJson.mockClear()
    getJson.mockResolvedValue({ buckets: [], incomplete: false })
    await vi.advanceTimersByTimeAsync(30000)
    expect(getJson).toHaveBeenCalledTimes(1)
    getJson.mockClear()
    await vi.advanceTimersByTimeAsync(600000)
    expect(getJson).toHaveBeenCalledTimes(0)
    stop()
  })

  it('reads nothing while the page is hidden and once when it is back', async () => {
    let hidden = true
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
    const range = periodRange('day', new Date())
    const listener = vi.fn()
    const stop = watchEnergyHistory(range, undefined, listener)
    await vi.advanceTimersByTimeAsync(180000)
    expect(getJson).toHaveBeenCalledTimes(0)
    hidden = false
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(0)
    expect(getJson).toHaveBeenCalledTimes(1)
    expect(listener).toHaveBeenCalledTimes(1)
    stop()
    vi.restoreAllMocks()
  })
})
