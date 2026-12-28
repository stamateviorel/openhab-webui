import * as api from '@/api'
import { ApiError } from '@/js/hey-api'

/**
 * Uploads a backup.
 *
 * @param file the backup
 * @throws {ApiError} with the reason given by the server
 */
export async function uploadBackup(file: File): Promise<void> {
  // The generated client treats a File as an empty object and removes it from the parameters, but keeps it in the options.
  const options = { body: file, throwOnError: true as const }
  try {
    await api.uploadBackup({ name: file.name, body: file }, options)
  } catch (error) {
    if (error instanceof ApiError) {
      const reason = (await error.response.json().catch(() => null)) as { error?: { message?: string } } | null
      throw new ApiError(reason?.error?.message ?? error.message, error.response)
    }
    throw error
  }
}
