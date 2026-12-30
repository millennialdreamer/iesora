import { afterEach, expect, test, vi } from 'vitest'
import { createApi } from '@iesora/shared'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('one refresh rotates credentials for concurrent calls, preserving POST idempotency', async () => {
  const calls: { path: string; key?: string; token?: string; credentials?: string }[] = []
  const tokenChanged = vi.fn()
  let count = 0
  vi.stubGlobal('fetch', async (path: string, options: RequestInit) => {
    const headers = options.headers as Record<string, string>
    calls.push({
      path,
      key: headers['Idempotency-Key'],
      token: headers.Authorization,
      credentials: options.credentials,
    })
    if (path.endsWith('/auth/refresh')) {
      count++
      await new Promise((r) => setTimeout(r, 5))
      return Response.json({ accessToken: 'rotated' })
    }
    if (headers.Authorization === 'Bearer initial')
      return Response.json({ error: { code: 'unauthorized', message: 'Expired' } }, { status: 401 })
    return Response.json({ ok: true })
  })
  const api = createApi('/api/v1', 'initial', undefined, tokenChanged)
  await Promise.all([
    api.get('/me'),
    api.post('/properties/example/inquiries', { message: '问询' }, 'key-123'),
  ])
  expect(count).toBe(1)
  expect(tokenChanged).toHaveBeenCalledWith('rotated')
  expect(calls.every((c) => c.credentials === 'include')).toBe(true)
  expect(calls.filter((c) => c.path.endsWith('inquiries')).map((c) => [c.key, c.token])).toEqual([
    ['key-123', 'Bearer initial'],
    ['key-123', 'Bearer rotated'],
  ])
})
test('chat socket authenticates in frame, polls every 5s on loss and stops after recovery or unmount', () => {
  vi.useFakeTimers()
  const sockets: Socket[] = []
  class Socket {
    constructor(readonly url: string) {
      sockets.push(this)
    }
    send = vi.fn()
    onopen?: () => void
    onclose?: () => void
    onmessage?: (e: { data: string }) => void
    close() {
      this.onclose?.()
    }
    receive(value: unknown) {
      this.onmessage?.({ data: JSON.stringify(value) })
    }
  }
  vi.stubGlobal('WebSocket', Socket)
  const api = createApi('https://local.invalid/api/v1', 'fixture-token')
  const sync = vi.fn()
  const off = api.subscribe('a', sync)
  const socket = sockets[0]!
  expect(socket.url).toBe('wss://local.invalid/api/v1/ws')
  socket.onopen?.()
  expect(socket.send).toHaveBeenCalledWith(JSON.stringify({ accessToken: 'fixture-token' }))
  socket.receive({ type: 'ready' })
  socket.receive({ type: 'message', threadId: 'b' })
  vi.advanceTimersByTime(10000)
  expect(sync).toHaveBeenCalledTimes(1)
  socket.receive({ type: 'message', threadId: 'a' })
  expect(sync).toHaveBeenCalledTimes(2)
  socket.close()
  vi.advanceTimersByTime(4999)
  expect(sync).toHaveBeenCalledTimes(2)
  vi.advanceTimersByTime(1)
  expect(sync).toHaveBeenCalledTimes(3)
  vi.advanceTimersByTime(5000)
  expect(sockets).toHaveLength(2)
  sockets[1]!.receive({ type: 'ready' })
  sync.mockClear()
  vi.advanceTimersByTime(15000)
  expect(sync).not.toHaveBeenCalled()
  off()
  vi.advanceTimersByTime(20000)
  expect(sync).not.toHaveBeenCalled()
  expect(sockets).toHaveLength(2)
})
