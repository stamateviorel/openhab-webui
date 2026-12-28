import { afterEach, describe, expect, it, vi } from 'vitest'

import { client } from '@/api/client.gen'
import { ApiError } from '@/js/hey-api'
import { uploadBackup } from './uploadBackup'

describe('uploadBackup', () => {
  const fetch = vi.fn<(request: Request) => Promise<Response>>()
  client.setConfig({ baseUrl: 'http://localhost/rest', fetch: fetch as unknown as typeof globalThis.fetch })

  afterEach(() => fetch.mockReset())

  it('sends the content of the file', async () => {
    fetch.mockResolvedValue(new Response(null, { status: 201 }))

    await uploadBackup(new File(['content'], 'my backup.zip'))

    const request = fetch.mock.calls[0]![0]
    expect(request.method).toBe('PUT')
    expect(request.url).toBe('http://localhost/rest/backups/my%20backup.zip')
    expect(request.headers.get('Content-Type')).toBe('application/zip')
    expect(await request.text()).toBe('content')
  })

  it.each([
    [JSON.stringify({ error: { message: 'The file is not a backup of openHAB' } }), 'The file is not a backup of openHAB'],
    ['<html>', 'Bad request']
  ])('reports why %s was refused', async (body, message) => {
    fetch.mockResolvedValue(new Response(body, { status: 400 }))

    await expect(uploadBackup(new File([''], 'other.zip'))).rejects.toThrow(new ApiError(message, new Response()))
  })
})
