import { ref } from 'vue'
import escape from 'lodash/escape'

import * as api from '@/api'
import { ApiError, getErrorMessage } from '@/js/hey-api'

/**
 * Tells whether the server applies the permissions of roles. It is `null` as long as this is not known.
 */
export function useAccessControl() {
  const accessControlEnabled = ref<boolean | null>(null)

  async function loadAccessControl() {
    try {
      const config = await api.getServiceConfig({ serviceId: 'org.openhab.authorization' })
      accessControlEnabled.value = String(config?.enabled) === 'true'
    } catch (error) {
      console.error('Failed to load the access control configuration:', error)
    }
  }

  return { accessControlEnabled, loadAccessControl }
}

/**
 * Returns the reason the server gives for an error, e.g. which users still have a role.
 * It is escaped, because it can contain names of users, and dialogs and toasts take HTML.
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
