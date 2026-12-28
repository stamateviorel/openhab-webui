import { computed, onBeforeUnmount, ref } from 'vue'

import * as api from '@/api'
import { ApiError } from '@/js/hey-api'
import { uploadBackup } from './uploadBackup'

const POLL_INTERVAL_MS = 2000

/**
 * Composable that provides the available backups and follows a running backup job until it has finished.
 *
 * @param onJobFinished called when a job that was running while this composable was in use has finished
 */
export function useBackups(onJobFinished: (job: api.BackupJob, isRestore: boolean) => void) {
  const backups = ref<api.Backup[]>([])
  const folder = ref<string>('')
  const job = ref<api.BackupJob | null>(null)
  const restore = ref<api.BackupRestore | null>(null)
  const restoreSupported = ref<boolean>(false)
  const preparingRestore = ref<boolean>(false)
  const running = computed<boolean>(() => job.value?.state === 'RUNNING')

  let pollTimer: ReturnType<typeof setTimeout> | undefined
  let disposed = false

  onBeforeUnmount(() => {
    disposed = true
    clearTimeout(pollTimer)
  })

  function schedulePoll() {
    clearTimeout(pollTimer)
    if (disposed) return
    pollTimer = setTimeout(() => {
      // The connection may be lost for a moment while the backup is still being created.
      load().catch(schedulePoll)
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

    if (running.value) {
      schedulePoll()
    } else if (wasRunning && job.value) {
      const restorePrepared = preparingRestore.value
      preparingRestore.value = false
      onJobFinished(job.value, restorePrepared)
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
    preparingRestore,
    load,
    create,
    remove,
    prepareRestore,
    cancelRestore,
    upload
  }
}
