// Build only the Leaflet renderer for the native map. No home page, API client or user data.
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { strict as assert } from 'node:assert'
import { css } from '../apps/web/tones'
const root = fileURLToPath(new URL('../', import.meta.url))
const web = resolve(root, 'apps/web')
const cartography = resolve(web, 'experience/maps')
const names = readdirSync(cartography)
  .filter((n) => /^(11|12|13)-\d+-\d+\.webp$/.test(n))
  .sort()
assert(names.length > 0)
const tiles = Object.fromEntries(
  names.map((n) => [
    n.slice(0, -5),
    'data:image/webp;base64,' + readFileSync(resolve(cartography, n)).toString('base64'),
  ]),
)
const result = await build({
  root: web,
  configFile: false,
  publicDir: false,
  mode: 'experience',
  envDir: false,
  logLevel: 'warn',
  plugins: [
    react(),
    {
      name: 'map-system-fonts',
      enforce: 'pre',
      transform(code, id) {
        if (id.endsWith('.css') && code.includes('/fonts/'))
          return code.replace(/@font-face\s*\{[^}]*\/fonts\/[^}]*\}/g, '')
      },
    },
  ],
  css,
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
    'import.meta.env.IESORA_CARTOGRAPHY': JSON.stringify(Object.keys(tiles)),
    'import.meta.env.VITE_API_URL': JSON.stringify(''),
    'import.meta.env.VITE_OSM_TILE_URL': JSON.stringify('https://tile.openstreetmap.org/{z}/{x}/{y}.png'),
  },
  resolve: { alias: { '@iesora/shared': resolve(root, 'packages/shared/src/index.ts') } },
  build: {
    write: false,
    cssCodeSplit: false,
    modulePreload: false,
    target: 'es2020',
    lib: { entry: resolve(web, 'src/atlas/PhoneMap.tsx'), formats: ['iife'], name: 'IesoraAtlas' },
    rollupOptions: { output: { inlineDynamicImports: true } },
    sourcemap: false,
  },
})
const out = (Array.isArray(result) ? result[0] : result).output
const program = out.find((v) => v.type === 'chunk' && v.isEntry)
const styles = out.find((v) => v.type === 'asset' && v.fileName.endsWith('.css'))
assert(program?.type === 'chunk' && styles?.type === 'asset' && out.length === 2)
assert(!program.imports.length && !program.dynamicImports.length)
assert(
  !/\/api\/v1|EXPO_PUBLIC_API_URL|localhost:431|\/auth\/otp|\/partner\/|\/admin\/|DATABASE_URL/.test(
    program.code,
  ),
)
const style = String(styles.source)
assert(!style.includes('/fonts/'))
const script = 'window.iesoraMapTiles=' + JSON.stringify(tiles) + ';\n' + program.code
const html = [
  '<!doctype html><html lang="zh"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">',
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: https://tile.openstreetmap.org https://disaportaldata.gsi.go.jp; font-src data:; base-uri 'none'; form-action 'none'\">",
  '<title>住晴地图</title><style>',
  style,
  'html,body,#root,.am-embed{height:100%;height:100dvh;width:100%;margin:0;padding:0;overflow:hidden}body{overscroll-behavior:none;-webkit-user-select:none;user-select:none}</style></head>',
  '<body><div id="root"></div><script>',
  script.replace(/<\/script/gi, '<\\/script'),
  '</script></body></html>',
].join('')
const dir = resolve(root, '.local/mobile-assets')
mkdirSync(dir, { recursive: true })
writeFileSync(resolve(dir, 'iesora-atlas.html'), html)
// Shipped with both binaries alongside the visible map credits.
const notices = [
  readFileSync(resolve(root, 'THIRD_PARTY_NOTICES.md'), 'utf8'),
  readFileSync(resolve(web, 'public/licenses.txt'), 'utf8'),
]
for (const name of [
  'react-native',
  'react-native-safe-area-context',
  'react-native-svg',
  'react-native-webview',
  '@expo/vector-icons',
  'zod',
]) {
  const folder = resolve(root, 'node_modules', name)
  const { version } = JSON.parse(readFileSync(resolve(folder, 'package.json'), 'utf8'))
  notices.push(name + ' ' + version + '\n' + readFileSync(resolve(folder, 'LICENSE'), 'utf8'))
}
writeFileSync(resolve(dir, 'iesora-notices.txt'), notices.join('\n\n'))
console.log('Native map:', names.length, 'bundled base tiles,', Buffer.byteLength(html), 'bytes')
