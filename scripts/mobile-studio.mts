// Compile only the interactive room editor. The device does not need a running browser server.
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { strict as assert } from 'node:assert'
const root = fileURLToPath(new URL('../', import.meta.url))
const web = resolve(root, 'apps/web')
const result = await build({
  root: web,
  configFile: false,
  publicDir: false,
  envDir: false,
  mode: 'experience',
  logLevel: 'warn',
  plugins: [react()],
  resolve: { alias: { '@iesora/shared': resolve(root, 'packages/shared/src/index.ts') } },
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    write: false,
    cssCodeSplit: false,
    modulePreload: false,
    target: 'es2020',
    sourcemap: false,
    lib: { entry: resolve(web, 'src/studio/PhoneStudio.tsx'), formats: ['iife'], name: 'IesoraStudio' },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
const out = (Array.isArray(result) ? result[0] : result).output
const program = out.find((v) => v.type === 'chunk' && v.isEntry)
const style = out.find((v) => v.type === 'asset' && v.fileName.endsWith('.css'))
assert(program?.type === 'chunk' && style?.type === 'asset' && out.length === 2)
assert(!program.imports.length && !program.dynamicImports.length)
assert(
  !/\/api\/v1|EXPO_PUBLIC|localhost:43|DATABASE_URL|\/auth\/otp|\/partner\/|\/admin\/|fetch\(/.test(
    program.code,
  ),
)
const examples = Array.from({ length: 20 }, (_, i) => {
  const file = 'room-' + String(i + 1).padStart(2, '0') + '-s.webp'
  return 'data:image/webp;base64,' + readFileSync(resolve(web, 'public/photos', file)).toString('base64')
})
const script = 'window.iesoraExamples=' + JSON.stringify(examples) + ';\n' + program.code
const html = [
  '<!doctype html><html lang="zh"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">',
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'\">",
  '<title>住晴 · 3D</title><style>',
  String(style.source),
  'html,body,#root{margin:0;padding:0;overflow:hidden;width:100%;height:100%;overscroll-behavior:none}</style></head>',
  '<body><div id="root"></div><script>',
  script.replace(/<\/script/gi, '<\\/script'),
  '</script></body></html>',
].join('')
const dir = resolve(root, '.local/mobile-assets')
mkdirSync(dir, { recursive: true })
writeFileSync(resolve(dir, 'iesora-studio.html'), html)
console.log('Offline studio ·', examples.length, 'references ·', Buffer.byteLength(html), 'bytes')
