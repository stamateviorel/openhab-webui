import { expect, it } from 'vitest'

import { ApiError } from '@/js/hey-api'
import { getErrorReason } from './useAccessControl'

it('returns the reason of the server, or else the message', async () => {
  const conflict = new ApiError('Conflict', new Response('{"error":{"message":"Role \'kids\' is assigned to: kim","http-code":409}}'))
  expect(await getErrorReason(conflict)).toBe('Role &#39;kids&#39; is assigned to: kim')
  // also when it is asked twice
  expect(await getErrorReason(conflict)).toBe('Role &#39;kids&#39; is assigned to: kim')
  expect(await getErrorReason(new ApiError('Bad Gateway', new Response('<html></html>')))).toBe('Bad Gateway')
  expect(await getErrorReason(new ApiError('Not Found', new Response('null')))).toBe('Not Found')
  expect(await getErrorReason(new Error('offline'))).toBe('offline')
})

it('escapes names, as dialogs take HTML', async () => {
  const conflict = new ApiError('Conflict', new Response('{"error":{"message":"assigned to: <img src=x onerror=alert(1)>"}}'))
  expect(await getErrorReason(conflict)).toBe('assigned to: &lt;img src=x onerror=alert(1)&gt;')
})
