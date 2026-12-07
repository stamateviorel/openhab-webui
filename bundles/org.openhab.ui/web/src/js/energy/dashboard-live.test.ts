import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import * as energyApi from './energy-api'
import { acquireLive, live, pollDue, releaseLive, sameReading } from './dashboard-live'

vi.mock('./energy-api', () => ({
  getEnergyParticipants: vi.fn(),
  getEnergyStatus: vi.fn(),
  getEnergyFlows: vi.fn()
}))
vi.mock('@/js/openhab', () => ({ default: { sse: { connect: vi.fn(() => ({})), close: vi.fn() } } }))

const participants = vi.mocked(energyApi.getEnergyParticipants)

describe('live view', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    participants.mockReset()
    vi.mocked(energyApi.getEnergyStatus).mockResolvedValue(null)
    vi.mocked(energyApi.getEnergyFlows).mockResolvedValue(null)
  })
  afterEach(() => {
    releaseLive()
    vi.useRealTimers()
  })

  it('tries again after a failed first load', async () => {
    participants.mockResolvedValueOnce(null)
    acquireLive()
    await vi.advanceTimersByTimeAsync(0)
    expect(live.available).toBe(false)
    participants.mockResolvedValue({ participants: [{ id: 'a' } as never], blocked: [] })
    await vi.advanceTimersByTimeAsync(10000)
    expect(live.available).toBe(true)
    expect(live.participants).toHaveLength(1)
  })

  it('reads the participants again every few minutes', async () => {
    participants.mockResolvedValue({ participants: [], blocked: [] })
    acquireLive()
    await vi.advanceTimersByTimeAsync(0)
    expect(participants).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(310000)
    expect(participants).toHaveBeenCalledTimes(2)
  })
})

describe('quiet live updates', () => {
  it('polls only when the event stream has been quiet for two intervals', () => {
    expect(pollDue(100000, 95000)).toBe(false)
    expect(pollDue(100000, 80001)).toBe(false)
    expect(pollDue(100000, 80000)).toBe(true)
    expect(pollDue(100000, 0)).toBe(true)
  })
  it('knows an unchanged reading, so that nothing is assigned', () => {
    expect(sameReading({ a: 1, b: [2] }, { a: 1, b: [2] })).toBe(true)
    expect(sameReading({ a: 1 }, { a: 2 })).toBe(false)
    expect(sameReading(null, { a: 1 })).toBe(false)
  })
})
