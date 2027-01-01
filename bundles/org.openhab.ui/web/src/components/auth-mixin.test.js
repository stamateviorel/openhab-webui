import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

import { useUserStore } from '@/js/stores/useUserStore'
import { needsSetup } from './auth-mixin'

const getUiComponentInNamespace = vi.hoisted(() => vi.fn())
vi.mock('@/api', () => ({ getUiComponentInNamespace }))

describe('needsSetup', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    getUiComponentInNamespace.mockReset()
    useUserStore().setUser({ name: 'boss', roles: ['administrator'] })
  })

  it('is true for an administrator if there is no overview page', async () => {
    getUiComponentInNamespace.mockRejectedValue({ response: { status: 404 } })
    expect(await needsSetup()).toBe(true)
  })

  it('is false if there is an overview page, or this is not known', async () => {
    getUiComponentInNamespace.mockResolvedValueOnce({ uid: 'overview' })
    expect(await needsSetup()).toBe(false)
    getUiComponentInNamespace.mockRejectedValueOnce({ response: { status: 503 } })
    expect(await needsSetup()).toBe(false)
    getUiComponentInNamespace.mockRejectedValueOnce(new Error('offline'))
    expect(await needsSetup()).toBe(false)
  })

  it('is false for users who cannot use the setup wizard', async () => {
    useUserStore().setUser({ name: 'kim', roles: ['kid'] })
    expect(await needsSetup()).toBe(false)
    expect(getUiComponentInNamespace).not.toHaveBeenCalled()
  })
})
