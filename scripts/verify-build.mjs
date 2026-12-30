import { readdirSync, readFileSync } from 'node:fs'
import { resolve, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url))
const blocked = [
  '@example.test',
  'local-browser',
  'local-google-identity',
  'previewCode',
  'demoCode',
  'DEMO_AUTH',
  '演示登录',
  '本地取码',
  'npm run admin:otp',
  'agent1@example',
  'dev-login',
  'demoLogin',
]
const encodings = ['utf8', 'utf16le']
const seen = new Set()
let files = 0
for (const target of ['apps/api/dist', 'apps/web/dist', 'apps/mobile/dist', 'packages/shared/dist']) {
  const dir = resolve(root, target)
  const paths = readdirSync(dir, { recursive: true, withFileTypes: true })
  if (!paths.some((f) => f.isFile() && /\.(js|hbc)$/.test(f.name)))
    throw Error('Missing compiled files in ' + target)
  for (const f of paths) {
    if (!f.isFile()) continue
    const path = resolve(f.parentPath, f.name),
      name = relative(root, path).replaceAll('\\', '/')
    if (/^apps\/api\/dist\/(prisma|test|dev)\//.test(name))
      throw Error('Test or seed code shipped with API: ' + name)
    if (name.startsWith('apps/mobile/dist/') && /\.(js|hbc)$/.test(name)) seen.add(name.split('/').at(-2))
    const data = readFileSync(path)
    for (const needle of blocked) {
      if (encodings.some((encoding) => data.includes(Buffer.from(needle, encoding))))
        throw Error('Development marker ' + needle + ' in ' + name)
    }
    files++
  }
}
for (const platform of ['web', 'android', 'ios'])
  if (!seen.has(platform)) throw Error('No Expo export for ' + platform)
console.log('Production check passed • ' + files + ' files • API, shared, Web, Expo web, Android, iOS')
