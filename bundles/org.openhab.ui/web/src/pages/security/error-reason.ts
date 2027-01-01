import escape from 'lodash/escape'

import { ApiError, getErrorMessage } from '@/js/hey-api'

/**
 * Returns the reason the server gives for an error, e.g. that the last administrator cannot be removed.
 * It is escaped, because it can contain names of users, and toasts and dialogs take HTML.
 */
export async function getErrorReason(error: unknown): Promise<string> {
  if (error instanceof ApiError) {
    try {
      const body = (await error.response.clone().json()) as { error?: { message?: string } }
      if (body.error?.message) return escape(body.error.message)
    } catch {
      // no JSON, so there is no reason in it
    }
  }
  return escape(getErrorMessage(error))
}
