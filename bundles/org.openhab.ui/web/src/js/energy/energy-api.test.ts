import { beforeEach, describe, expect, it, vi } from 'vitest'

import api from '@/js/openhab/api'

import { updateServiceSettings } from './energy-api'

vi.mock('@/js/openhab/api', () => ({ default: { get: vi.fn(), put: vi.fn() } }))

const get = api.get as unknown as ReturnType<typeof vi.fn>
const put = api.put as unknown as ReturnType<typeof vi.fn>

const URI = '/rest/services/org.openhab.core.energy/config'

describe('updateServiceSettings', () => {
  beforeEach(() => {
    get.mockReset()
    put.mockReset()
    put.mockResolvedValue(undefined)
  })

  it('sends only the changed key and leaves the keys of the other components alone', async () => {
    get.mockResolvedValue({ shadowMode: true, objective: 'cost', overcapacitySlots: 4, 'service.pid': 'org.openhab.core.energy' })
    const next = await updateServiceSettings(URI, (current) => ({ ...current, objective: 'carbon' }))
    expect(put).toHaveBeenCalledTimes(1)
    expect(put).toHaveBeenCalledWith(URI, { objective: 'carbon' })
    expect(next).toEqual({ shadowMode: true, objective: 'carbon', overcapacitySlots: 4 })
  })

  it('removes a key with null and does not write when nothing changed', async () => {
    get.mockResolvedValue({ shadowMode: true, objective: 'cost' })
    await updateServiceSettings(URI, ({ objective: _o, ...rest }) => rest)
    expect(put).toHaveBeenCalledWith(URI, { objective: null })
    put.mockClear()
    await updateServiceSettings(URI, (current) => current)
    expect(put).not.toHaveBeenCalled()
  })

  it('reads the configuration again for every write', async () => {
    get.mockResolvedValueOnce({ a: 1 }).mockResolvedValueOnce({ a: 1, b: 2 })
    await Promise.all([updateServiceSettings(URI, (c) => ({ ...c, a: 5 })), updateServiceSettings(URI, (c) => ({ ...c, a: 6 }))])
    expect(get).toHaveBeenCalledTimes(2)
    expect(put.mock.calls.map((c) => c[1])).toEqual([{ a: 5 }, { a: 6 }])
  })
})
