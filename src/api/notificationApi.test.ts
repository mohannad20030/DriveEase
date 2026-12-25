import { afterEach, describe, expect, it, vi } from 'vitest'
import { getNotifications, markAllAsRead, markAsRead } from './notificationApi'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('notificationApi', () => {
  it('uses the notifications list and read endpoints', async () => {
    const requests: Array<{ url: string; method: string }> = []
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      requests.push({ url: String(input), method: init?.method ?? 'GET' })
      return init?.method === 'PATCH' ? new Response(null, { status: 204 }) : Response.json([])
    })

    await getNotifications()
    await markAsRead(12)
    await markAllAsRead()

    expect(requests).toEqual([
      { url: 'http://api.test/api/notifications/me', method: 'GET' },
      { url: 'http://api.test/api/notifications/12/read', method: 'PATCH' },
      { url: 'http://api.test/api/notifications/read-all', method: 'PATCH' },
    ])
  })
})
