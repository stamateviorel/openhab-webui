import { computed, onBeforeUnmount, ref } from 'vue'

import * as api from '@/api'
import { ApiError, isUnauthorized } from '@/js/hey-api'
import { uploadBackup } from './uploadBackup'

const POLL_INTERVAL_MS = 2000

/**
 * Composable that provides the available backups and follows a running backup job until it has finished.
 *
 * @param onJobFinished called when a job that was running while this composable was in use has finished
 * @param onRestarted called when openHAB is available again after it was restarted to restore a backup
 */
export function useBackups(onJobFinished: (job: api.BackupJob, isRestore: boolean) => void, onRestarted: () => void) {
  const backups = ref<api.Backup[]>([])
  const folder = ref<string>('')
  const job = ref<api.BackupJob | null>(null)
  const restore = ref<api.BackupRestore | null>(null)
  const restoreSupported = ref<boolean>(false)
  const restartSupported = ref<boolean>(false)
  const preparingRestore = ref<boolean>(false)
  const restarting = ref<boolean>(false)
  const running = computed<boolean>(() => job.value?.state === 'RUNNING')

  let pollTimer: ReturnType<typeof setTimeout> | undefined
  let disposed = false
  let stopped = false

  onBeforeUnmount(() => {
    disposed = true
    clearTimeout(pollTimer)
  })

  function schedulePoll() {
    clearTimeout(pollTimer)
    if (disposed) return
    pollTimer = setTimeout(() => {
      // The connection may be lost for a moment while the backup is still being created.
      load().catch((error) => {
        if (!isUnauthorized(error)) {
          stopped = true
        } else if (restarting.value && stopped) {
          // The user has to log in again, because the sessions were restored as well.
          void finishRestart()
          return
        }
        // Requests are unauthorized while openHAB is stopping, too.
        schedulePoll()
      })
    }, POLL_INTERVAL_MS)
  }

  async function load() {
    const data = await api.getBackups()
    if (disposed) return

    const wasRunning = running.value
    backups.value = data?.backups ?? []
    folder.value = data?.folder ?? ''
    job.value = data?.job ?? null
    restore.value = data?.restore ?? null
    restoreSupported.value = data?.restoreSupported ?? false
    restartSupported.value = data?.restartSupported ?? false

    if (restarting.value) {
      if (restore.value?.state === 'PENDING') {
        schedulePoll()
      } else {
        await finishRestart()
      }
    } else if (running.value) {
      schedulePoll()
    } else if (wasRunning && job.value) {
      const restorePrepared = preparingRestore.value
      preparingRestore.value = false
      if (restorePrepared && restartSupported.value && restore.value?.state === 'PENDING') {
        restarting.value = true
        stopped = false
        schedulePoll()
      }
      onJobFinished(job.value, restorePrepared)
    }
  }

  async function finishRestart() {
    // The API is available before the pages are.
    const available = await fetch(window.location.href).then(
      (response) => response.ok,
      () => false
    )
    if (available) {
      onRestarted()
    } else {
      schedulePoll()
    }
  }

  async function create() {
    try {
      await api.createBackup()
    } catch (error) {
      if (!(error instanceof ApiError && error.response.status === 409)) throw error
      // A backup has already been started somewhere else, which is followed instead.
    }
    follow()
  }

  function follow() {
    job.value = { state: 'RUNNING', name: '', error: '', skippedFiles: [] }
    schedulePoll()
  }

  async function prepareRestore(name: string, backupCurrentState: boolean) {
    await api.restoreBackup({ name, backupCurrentState })
    preparingRestore.value = true
    follow()
  }

  async function cancelRestore() {
    await api.cancelBackupRestore()
    await load()
  }

  async function upload(file: File) {
    await uploadBackup(file)
    await load()
  }

  async function remove(name: string) {
    await api.deleteBackup({ name })
    await load()
  }

  return {
    backups,
    folder,
    job,
    running,
    restore,
    restoreSupported,
    restartSupported,
    restarting,
    preparingRestore,
    load,
    create,
    remove,
    prepareRestore,
    cancelRestore,
    upload
  }
}
