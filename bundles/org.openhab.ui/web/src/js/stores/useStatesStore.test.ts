import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { client } from '@/api/client.gen'
import { useStatesStore } from './useStatesStore'

vi.mock('@/js/openhab/sse', () => ({
  default: {
    connectStateTracker: (_path: string, ready: (id: string) => void) => {
      ready('abc')
      return {}
    },
    close: vi.fn()
  }
}))

describe('useStatesStore', () => {
  const fetchMock = vi.fn(async (_request: Request) => new Response('', { status: 200 }))

  beforeEach(() => {
    setActivePinia(createPinia())
    fetchMock.mockClear()
    client.setConfig({ baseUrl: 'http://localhost/rest', fetch: fetchMock as unknown as typeof fetch })
  })

  it('tracks the Items the user may read, also when others are not permitted', async () => {
    const store = useStatesStore()
    store.startTrackingStates()
    void store.trackedItems['Lamp']

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))

    for (const [request] of fetchMock.mock.calls) {
      expect(request.url).toBe('http://localhost/rest/events/states/abc?onlyPermitted=true')
    }
    expect(await fetchMock.mock.calls[1]![0].json()).toEqual(['Lamp'])
    store.stopTrackingStates()
  })
})
