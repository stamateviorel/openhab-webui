import { describe, expect, it } from 'vitest'

import { ApiError } from '@/js/hey-api'
import { getErrorReason } from './error-reason'

describe('getErrorReason', () => {
  it('returns the escaped message of the server', async () => {
    const body = JSON.stringify({ error: { message: "A user with name '<b>' already exists." } })
    const error = new ApiError('Conflict', new Response(body, { status: 409 }))
    expect(await getErrorReason(error)).toBe('A user with name &#39;&lt;b&gt;&#39; already exists.')
  })

  it('falls back to the message of the error', async () => {
    expect(await getErrorReason(new ApiError('Bad Gateway', new Response('<html>', { status: 502 })))).toBe('Bad Gateway')
    expect(await getErrorReason(new Error('offline'))).toBe('offline')
  })
})
