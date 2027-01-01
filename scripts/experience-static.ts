import { readFileSync, writeFileSync, copyFileSync, mkdirSync, readdirSync, lstatSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import assert from 'node:assert/strict'
import { homes, schools, agents, samples } from '../apps/web/src/experience/catalog'

const pages = process.argv.includes('--pages')
const output = resolve(pages ? '.local/pages-preview/iesora-campus' : '.local/experience-build')
const html = readFileSync(resolve(output, 'index.html'), 'utf8')
if (pages) {
  assert.match(html, /src="\/iesora-campus\/assets\//)
  assert.doesNotMatch(html, /\b(?:src|href)="\/(?!iesora-campus\/)/)
}
// The street map is the one thing pages may load from elsewhere.
assert.match(html, /connect-src https:\/\/tiles\.openfreemap\.org; worker-src blob:;/)
assert.match(html, /form-action 'none'/)
const notices = readFileSync(resolve(output, 'licenses.txt'), 'utf8')
for (const text of [
  'millennialdreamer',
  'OpenStreetMap',
  'Leaflet',
  'Lucide',
  'Meta Platforms',
  'MapLibre',
]) {
  assert(notices.includes(text), 'Missing license or attribution for ' + text)
}
const paths = new Map([
  ['home', '认识住晴'],
  ['city', '多地通勤地图'],
  ['explore', '地图找房'],
  ['listing', '房源详情'],
  ['messages', '本机模拟会话'],
  ['me/history', '浏览记录'],
  ['me/activity', '本机记录'],
  ['unit', '房源详情和周围地图'],
  ['rent', '按学校找房的地图'],
  ['compare', '房源对比'],
  ['schools', '按学校找房'],
  ['me', '本机记录'],
  ['me/favorites', '收藏'],
  ['guide/initial-costs', '入住费用指南'],
  ['guide/online-viewing', '线上看房指南'],
  ['guide/walk-the-route', '通学路线指南'],
  ['agents', '示例中介'],
  ['rental-statement', '体验说明'],
])
for (const h of homes) {
  const slug = 'rent/' + h.id
  paths.set(slug, h.title + ' · 月支出 ' + h.monthly.toLocaleString('en-US') + ' 日元')
  paths.set(slug + '/costs', h.title + ' · 入住费用明细')
}
for (const s of schools) paths.set('schools/' + s.id, s.nameZh + '周边')
for (const a of agents) paths.set('agents/' + a.id, a.company + ' · 示例房源')
// Explicit files keep inbound links usable on static hosts without a rewrite rule.
for (const [route, title] of paths) {
  assert.match(route, /^[a-z0-9/-]+$/)
  assert(!/[<>"&]/.test(title))
  const target = resolve(output, route, 'index.html')
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(
    target,
    html
      .replace(/<title>.*?<\/title>/, '<title>' + title + ' · 住晴 Iesora</title>')
      .replace(
        /property="og:title" content="[^"]*"/,
        'property="og:title" content="' + title + ' · 住晴 Iesora"',
      ),
  )
}
const expected = new Set([
  'index.html',
  'icon.svg',
  'licenses.txt',
  'rooms/empty.webp',
  'rooms/staged.webp',
  ...readdirSync(resolve('apps/web/public/photos')).map((name) => {
    assert.match(name, /^(room|kitchen|bath|building|town)-\d\d(-s)?\.webp$/)
    return 'photos/' + name
  }),
  ...['OFL-NotoSansSC.txt', 'OFL-NotoSerifSC.txt', 'sans-black.woff2', 'serif-bold.woff2'].map(
    (s) => 'fonts/' + s,
  ),
  ...[...paths.keys()].map((s) => s + '/index.html'),
])
const mapRoot = resolve('apps/web/experience/maps')
mkdirSync(resolve(output, 'maps'), { recursive: true })
const maps = readdirSync(mapRoot)
for (const map of maps) {
  assert.match(map, /^(11|12|13)-\d+-\d+\.webp$/)
  const source = resolve(mapRoot, map)
  assert(lstatSync(source).isFile())
  const data = readFileSync(source)
  assert.equal(data.subarray(0, 4).toString(), 'RIFF')
  assert.equal(data.subarray(8, 12).toString(), 'WEBP')
  assert(data.length < 1000000)
  copyFileSync(source, resolve(output, 'maps', map))
  expected.add('maps/' + map)
}
assert(maps.includes('12-3637-1612.webp'))
const files = readdirSync(output, { recursive: true, encoding: 'utf8' })
for (const entry of files) {
  const name = entry.replaceAll('\\', '/'),
    target = resolve(output, entry),
    stat = lstatSync(target)
  assert(!stat.isSymbolicLink())
  if (stat.isDirectory()) continue
  assert(
    expected.delete(name) || /^assets\/[a-zA-Z0-9_-]+\.(css|js)$/.test(name),
    'Unexpected public file ' + name,
  )
  if (/\.(webp|woff2)$/.test(name)) continue
  // The map library is the only code that may ask for anything over the network.
  const data = readFileSync(target, 'utf8').replace(
    /^assets\/maplibre-/.test(name) ? /\bfetch\(/g : /$^/,
    '',
  )
  assert.doesNotMatch(
    data,
    /\/api\/v1|\/admin\b|\/partner\b|\/auth\/|\/apply\b|DATABASE_URL|SECRET_KEY|@example\.test|licenseFileKey|addressFull|totpSecret|accessToken|refreshToken|serviceFeeRateBp|\/Users\/|sourceMappingURL|127\.0\.0\.1|localhost|fetch\(|XMLHttpRequest\(|WebSocket\(/,
    'Private or network dependency in ' + name,
  )
}
assert.equal(expected.size, 0)
console.log(
  'Static-only package verified.',
  paths.size + 1,
  'entry pages,',
  samples().homes.length,
  'fictional homes,',
  schools.length,
  'schools.',
)
