// @vitest-environment node
import { test, expect } from 'vitest'
import { createServer } from 'vite'
import type { AddressInfo } from 'node:net'
import { createApi, yen } from '@iesora/shared'

test('real Vite history routes return distinct share tags and disabled P2 pages return HTTP 404', async () => {
  const base = process.env.VITE_API_URL!
  const api = createApi(base)
  const [first, second] = await api.properties()
  const site = await createServer({
    configFile: 'vite.config.ts',
    cacheDir: 'node_modules/.vite-http-tests',
    server: {
      port: 15173,
      strictPort: false,
      host: '127.0.0.1',
      open: false,
      hmr: false,
      watch: null,
      preTransformRequests: false,
    },
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  try {
    await site.listen()
    const origin = 'http://127.0.0.1:' + (site.httpServer!.address() as AddressInfo).port
    for (const p of [first!, second!]) {
      const response = await fetch(origin + '/rent/' + p.id)
      expect(response.status).toBe(200)
      const html = await response.text()
      expect(html).toContain('<title>' + p.title + ' · ' + yen(p.monthly) + ' · 住晴 Iesora</title>')
      expect(html.match(/property="og:image"/g)).toHaveLength(1)
      expect(html).toContain('/api/v1/properties/' + p.id + '/share.webp')
      const image = await fetch(origin + '/api/v1/properties/' + p.id + '/share.webp')
      expect(image.headers.get('content-type')).toMatch(/^image\/webp/)
      expect(Buffer.from(await image.arrayBuffer()).toString('ascii', 8, 12)).toBe('WEBP')
    }
    for (const path of [
      '/stays',
      '/stays/' + first!.id,
      '/community',
      '/market',
      '/help',
      '/events',
      '/groups',
      '/me/stays',
      '/host',
      '/wallet',
      '/pay/result',
    ]) {
      const res = await fetch(origin + path, { headers: { Accept: 'text/html' } })
      expect(res.status, path).toBe(404)
      await res.text()
    }
    const after = await api.properties()
    expect(after.find((p) => p.id === first!.id)!.viewCount).toBe(first!.viewCount)
  } finally {
    await site.close()
  }
})
