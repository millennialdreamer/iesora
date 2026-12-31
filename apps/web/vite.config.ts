import { defineConfig, type Plugin, type Connect } from 'vite'
import react from '@vitejs/plugin-react'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { css } from './darkTheme'
const target = process.env.API_ORIGIN ?? 'http://127.0.0.1:4310'
const proxy = { '/api': { target, ws: true } }
const escapeAttr = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
function pages(): Plugin {
  function handle(
    root: string,
    transform?: (path: string, html: string) => Promise<string>,
  ): Connect.NextHandleFunction {
    return async (req, res, next) => {
      if (req.method !== 'GET' || !req.url) return next()
      const path = new URL(req.url, 'http://localhost').pathname
      const match = path.match(/^\/rent\/([a-f0-9-]{36})$/i)
      const reserved =
        /^\/(stays|me\/stays|host|pay\/result|wallet|community|market|help|events|groups)(\/|$)/.test(path)
      if (!match && !reserved) return next()
      try {
        let html = await readFile(resolve(root, 'index.html'), 'utf8'),
          status = 200
        if (match) {
          const response = await fetch(target + '/api/v1/properties/' + match[1] + '/share', {
            signal: AbortSignal.timeout(4000),
          })
          if (response.ok) {
            const info = (await response.json()) as { title: string; image: string }
            const protocol = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'
            const origin = process.env.SITE_ORIGIN || protocol + '://' + req.headers.host
            const title = escapeAttr(info.title)
            html = html.replace(
              /<title>.*?<\/title>/,
              () =>
                '<title>' +
                title +
                '</title><meta property="og:title" content="' +
                title +
                '"><meta property="og:image" content="' +
                escapeAttr(origin + info.image) +
                '"><meta property="og:url" content="' +
                escapeAttr(origin + path) +
                '">',
            )
          } else if (response.status === 404) status = 404
        } else {
          const features = (await fetch(target + '/api/v1/system/features', {
            signal: AbortSignal.timeout(3000),
          }).then((r) => r.json())) as Record<string, boolean>
          const key = /^\/(stays|me\/stays|host)/.test(path)
            ? 'stays'
            : /^\/(pay|wallet)/.test(path)
              ? 'payment'
              : 'community'
          if (!features[key]) status = 404
        }
        res.statusCode = status
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.end(transform ? await transform(path, html) : html)
      } catch {
        if (reserved) {
          res.statusCode = 404
          res.end('404')
          return
        }
        next()
      }
    }
  }
  return {
    name: 'iesora-page-head',
    configureServer(server) {
      server.middlewares.use(handle(server.config.root, server.transformIndexHtml.bind(server)))
    },
    configurePreviewServer(server) {
      server.middlewares.use(handle(resolve(server.config.root, server.config.build.outDir)))
    },
  }
}
export default defineConfig({
  // Keep the live map WebView usable while the HTTP routing tests start Vite.
  cacheDir: 'node_modules/.vite-iesora',
  plugins: [react(), pages()],
  css,
  // Watch shared source once, not every emitted file while the API restarts.
  resolve: {
    alias: {
      '@iesora/shared': fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)),
    },
  },
  server: { host: '127.0.0.1', port: Number(process.env.WEB_PORT || 5173), strictPort: true, proxy },
  preview: { host: '127.0.0.1', proxy },
})
