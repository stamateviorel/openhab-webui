import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, ref } from 'vue'

import { useHistoryData } from './history-data'
import { periodRange } from './history-period'

const read = vi.fn()
vi.mock('./history-api', () => ({
  getEnergyHistory: (...args: unknown[]) => read(...args),
  watchEnergyHistory: vi.fn(() => () => {})
}))

const answer = (solar: number) => ({
  data: {
    from: '',
    to: '',
    interval: 'hour',
    unit: 'kWh',
    buckets: [{ start: 's', end: 'e', solar }],
    totals: { solar },
    consumers: [],
    warnings: []
  },
  error: null
})

function mount(range: ReturnType<typeof ref>) {
  let api!: ReturnType<typeof useHistoryData>
  const el = document.createElement('div')
  const app = createApp(
    defineComponent({
      setup() {
        api = useHistoryData(range as never, () => undefined)
        return () => h('div')
      }
    })
  )
  app.mount(el)
  return { api, app }
}

describe('history data of a card', () => {
  beforeEach(() => {
    read.mockReset()
    read.mockResolvedValue(answer(1))
  })
  afterEach(() => vi.restoreAllMocks())

  it('does not load again, nor show the progress, for a period that is the same one in a new object', async () => {
    const range = ref(periodRange('year', new Date(2026, 5, 1)))
    const { api, app } = mount(range)
    await vi.waitFor(() => expect(api.loading.value).toBe(false))
    expect(read).toHaveBeenCalledTimes(1)
    range.value = periodRange('year', new Date(2026, 5, 1))
    await nextTick()
    expect(api.loading.value).toBe(false)
    expect(read).toHaveBeenCalledTimes(1)
    app.unmount()
  })

  it('loads again for another period', async () => {
    const range = ref(periodRange('year', new Date(2026, 5, 1)))
    const { api, app } = mount(range)
    await vi.waitFor(() => expect(api.loading.value).toBe(false))
    range.value = periodRange('year', new Date(2025, 5, 1))
    await nextTick()
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2))
    app.unmount()
  })
})
