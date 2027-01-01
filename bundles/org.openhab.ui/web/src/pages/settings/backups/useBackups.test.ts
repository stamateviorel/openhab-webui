import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, type App } from 'vue'

import * as api from '@/api'
import { ApiError } from '@/js/hey-api'
import { uploadBackup } from './uploadBackup'
import { useBackups } from './useBackups'

vi.mock('@/api', () => ({
  getBackups: vi.fn(),
  createBackup: vi.fn(),
  deleteBackup: vi.fn(),
  restoreBackup: vi.fn(),
  cancelBackupRestore: vi.fn(),
  copyBackupToDestination: vi.fn(),
  authorizeBackupDestination: vi.fn()
}))
vi.mock('./uploadBackup', () => ({ uploadBackup: vi.fn() }))

const backup = { name: 'openhab-backup-1.zip', created: '2026-12-26T12:00:00Z', size: 1, version: '5.4.0' }
const respondWith = (...responses: object[]) => {
  const mock = vi.mocked(api.getBackups)
  mock.mockReset()
  responses.forEach((response) => mock.mockResolvedValueOnce(response as never))
}

describe('useBackups', () => {
  const onJobFinished = vi.fn()
  const onRestarted = vi.fn()
  const onAuthorized = vi.fn()
  let app: App
  let composable: ReturnType<typeof useBackups>

  beforeEach(() => {
    vi.useFakeTimers()
    onJobFinished.mockReset()
    onRestarted.mockReset()
    onAuthorized.mockReset()
    app = createApp({
      setup() {
        composable = useBackups(onJobFinished, onRestarted, onAuthorized)
        return () => null
      }
    })
    app.mount(document.createElement('div'))
  })

  afterEach(() => {
    app.unmount()
    vi.useRealTimers()
  })

  it('follows a copy until it is complete', async () => {
    respondWith(
      { destinations: [{ id: 'smb', state: 'READY', uploading: backup.name }] },
      { destinations: [{ id: 'smb', state: 'READY', lastBackup: backup.name }] }
    )

    await composable.copy(backup.name, 'smb')
    await vi.advanceTimersByTimeAsync(10000)

    expect(api.copyBackupToDestination).toHaveBeenCalledWith({ name: backup.name, destination: 'smb' })
    expect(composable.destinations.value[0]?.lastBackup).toBe(backup.name)
    expect(api.getBackups).toHaveBeenCalledTimes(2)
  })

  it('reports when the user has allowed the access', async () => {
    vi.mocked(api.authorizeBackupDestination).mockResolvedValueOnce({
      url: 'https://example.org',
      code: 'ABC',
      expires: new Date(Date.now() + 60000).toISOString()
    } as never)
    respondWith({ destinations: [{ id: 'cloud', state: 'AUTHORIZATION_REQUIRED' }] }, { destinations: [{ id: 'cloud', state: 'READY' }] })

    expect((await composable.authorize('cloud')).code).toBe('ABC')
    await vi.advanceTimersByTimeAsync(2000)
    expect(onAuthorized).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(10000)

    expect(onAuthorized).toHaveBeenCalledOnce()
    expect(api.getBackups).toHaveBeenCalledTimes(2)
  })

  it('stops waiting for the user when the code has expired', async () => {
    vi.mocked(api.authorizeBackupDestination).mockResolvedValueOnce({ expires: new Date(Date.now() + 3000).toISOString() } as never)
    const waiting = { destinations: [{ id: 'cloud', state: 'AUTHORIZATION_REQUIRED' }] }
    respondWith(waiting, waiting, waiting)

    await composable.authorize('cloud')
    await vi.advanceTimersByTimeAsync(20000)

    expect(onAuthorized).not.toHaveBeenCalled()
    expect(api.getBackups).toHaveBeenCalledTimes(2)
  })

  it('does not report or poll a job that finished before', async () => {
    respondWith({
      folder: '/backups',
      backups: [backup],
      job: { state: 'COMPLETED', name: backup.name },
      nextAutomaticBackup: '2026-12-27T02:00:00Z'
    })

    await composable.load()
    await vi.advanceTimersByTimeAsync(10000)

    expect(composable.backups.value).toEqual([backup])
    expect(composable.folder.value).toBe('/backups')
    expect(composable.nextAutomaticBackup.value).toBe('2026-12-27T02:00:00Z')
    expect(onJobFinished).not.toHaveBeenCalled()
    expect(api.getBackups).toHaveBeenCalledTimes(1)
  })

  it('follows a created backup until it has finished', async () => {
    respondWith({ backups: [], job: { state: 'RUNNING' } }, { backups: [backup], job: { state: 'COMPLETED', name: backup.name } })

    await composable.create()
    expect(composable.running.value).toBe(true)
    await vi.advanceTimersByTimeAsync(2000)
    expect(composable.running.value).toBe(true)
    await vi.advanceTimersByTimeAsync(2000)

    expect(composable.running.value).toBe(false)
    expect(composable.backups.value).toEqual([backup])
    expect(onJobFinished).toHaveBeenCalledExactlyOnceWith({ state: 'COMPLETED', name: backup.name }, false)
    await vi.advanceTimersByTimeAsync(10000)
    expect(api.getBackups).toHaveBeenCalledTimes(2)
  })

  it('keeps following the job after a lost connection', async () => {
    respondWith()
    vi.mocked(api.getBackups)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ backups: [backup], job: { state: 'COMPLETED' } } as never)

    await composable.create()
    await vi.advanceTimersByTimeAsync(4000)

    expect(composable.running.value).toBe(false)
    expect(onJobFinished).toHaveBeenCalledOnce()
  })

  it('follows a backup that has been started somewhere else', async () => {
    vi.mocked(api.createBackup).mockRejectedValueOnce(new ApiError('Conflict', new Response(null, { status: 409 })))
    respondWith({ backups: [backup], job: { state: 'COMPLETED', name: backup.name } })

    await composable.create()
    expect(composable.running.value).toBe(true)
    await vi.advanceTimersByTimeAsync(2000)

    expect(onJobFinished).toHaveBeenCalledOnce()
  })

  it('reports a backup that cannot be started', async () => {
    vi.mocked(api.createBackup).mockRejectedValueOnce(new ApiError('Forbidden', new Response(null, { status: 403 })))

    await expect(composable.create()).rejects.toThrow('Forbidden')
    expect(composable.running.value).toBe(false)
  })

  it('follows a restore until it is waiting for the restart', async () => {
    const restore = { state: 'PENDING', name: backup.name }
    respondWith({ job: { state: 'RUNNING' } }, { restoreSupported: true, restore, job: { state: 'COMPLETED' } })

    await composable.prepareRestore(backup.name, false)
    expect(api.restoreBackup).toHaveBeenCalledExactlyOnceWith({ name: backup.name, backupCurrentState: false })
    await vi.advanceTimersByTimeAsync(2000)
    expect(composable.preparingRestore.value).toBe(true)
    await vi.advanceTimersByTimeAsync(2000)

    expect(composable.preparingRestore.value).toBe(false)
    expect(composable.restoreSupported.value).toBe(true)
    expect(composable.restore.value).toEqual(restore)
    expect(onJobFinished).toHaveBeenCalledExactlyOnceWith({ state: 'COMPLETED' }, true)
  })

  describe('when openHAB restarts to restore a backup', () => {
    const pending = { restartSupported: true, restore: { state: 'PENDING', name: backup.name }, job: { state: 'COMPLETED' } }

    beforeEach(async () => {
      respondWith(pending, pending)
      await composable.prepareRestore(backup.name, true)
      await vi.advanceTimersByTimeAsync(4000)
      expect(composable.restarting.value).toBe(true)
      expect(onJobFinished).toHaveBeenCalledTimes(1)
      vi.mocked(api.getBackups)
        .mockRejectedValueOnce(new ApiError('Unauthorized', new Response(null, { status: 401 })))
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockRejectedValueOnce(new ApiError('Not Found', new Response(null, { status: 404 })))
      await vi.advanceTimersByTimeAsync(6000)
      expect(onRestarted).not.toHaveBeenCalled()
    })

    afterEach(() => vi.unstubAllGlobals())

    const respondToPageWith = (...states: number[]) => {
      const fetch = vi.fn()
      states.forEach((status) => fetch.mockResolvedValueOnce(new Response(null, { status })))
      vi.stubGlobal('fetch', fetch)
    }

    it.each(['COMPLETED', 'FAILED'])('waits until the restore is %s', async (state) => {
      const finished = { restartSupported: true, restore: { state, name: backup.name } } as never
      vi.mocked(api.getBackups).mockResolvedValueOnce(finished).mockResolvedValueOnce(finished)
      respondToPageWith(404, 200)
      await vi.advanceTimersByTimeAsync(2000)
      expect(onRestarted).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(10000)

      expect(onRestarted).toHaveBeenCalledTimes(1)
      expect(onJobFinished).toHaveBeenCalledTimes(1)
    })

    it('stops waiting if the user has to log in again', async () => {
      respondToPageWith(200)
      vi.mocked(api.getBackups).mockRejectedValueOnce(new ApiError('Unauthorized', new Response(null, { status: 401 })))
      await vi.advanceTimersByTimeAsync(10000)

      expect(onRestarted).toHaveBeenCalledTimes(1)
    })
  })

  it('reports a restore that cannot be started', async () => {
    vi.mocked(api.restoreBackup).mockRejectedValueOnce(new ApiError('Conflict', new Response(null, { status: 409 })))

    await expect(composable.prepareRestore(backup.name, true)).rejects.toThrow('Conflict')
    expect(composable.running.value).toBe(false)
    expect(composable.preparingRestore.value).toBe(false)
  })

  it('updates the list after cancelling a restore and uploading a backup', async () => {
    respondWith({ restore: null }, { backups: [backup] })
    const file = new File(['content'], backup.name)

    await composable.cancelRestore()
    expect(composable.restore.value).toBeNull()
    await composable.upload(file)

    expect(uploadBackup).toHaveBeenCalledExactlyOnceWith(file)
    expect(composable.backups.value).toEqual([backup])
  })

  it('stops polling when the page is closed', async () => {
    respondWith()

    await composable.create()
    app.unmount()
    await vi.advanceTimersByTimeAsync(10000)

    expect(api.getBackups).not.toHaveBeenCalled()
  })
})
