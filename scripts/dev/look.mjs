// Opens pages in a hidden browser, acts on them and saves screenshots.
//
//   npm run look -- '[["home",1440,900,"b","-","zh",{"walk":5,"budget":80000},"shot"]]'
//   npm run look -- jobs.json            the same list kept in a file
//   BASE=http://127.0.0.1:5178/iesora-campus npm run look -- jobs.json      the public build
//   BASE=https://millennialdreamer.github.io/iesora-campus npm run look -- jobs.json   live
//
// One job: [name, width, height, look a|b|c|d, theme light|dark|-, language zh|ja|en, page, ...steps]
// page: null for the map, an object of map conditions, or a path such as "/unit?id=300".
// A width under 500 behaves like a phone. Files go to .local/shots/<name>-<n>.jpg
//
// Steps: shot | full | wait=ms | click=css | hover=css | at=x,y | dbl=x,y | move=x,y | right=x,y
//        tap=x,y | drag=x1,y1,x2,y2 | scroll=px | type=text | key=Enter | eval=js
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const out = fileURLToPath(new URL('../../.local/shots/', import.meta.url))
const base = (process.env.BASE || 'http://127.0.0.1:5174').replace(/\/$/, '')
const input = process.argv[2]
if (!input)
  throw Error('Pass a list of jobs or a JSON file. The format is at the top of scripts/dev/look.mjs')
const jobs = JSON.parse(existsSync(input) ? readFileSync(input, 'utf8') : input)
mkdirSync(out, { recursive: true })

const playwright = () => {
  const folders = [
    execSync('npm root -g').toString().trim(),
    '/opt/homebrew/lib/node_modules',
    '/usr/local/lib/node_modules',
  ]
  for (const from of [import.meta.url, ...folders.map((f) => join(f, 'x.js'))])
    try {
      return createRequire(from)('playwright')
    } catch {}
  throw Error('Playwright is missing. Run: npm install -g playwright && npx playwright install chromium')
}
const { chromium } = playwright()
const args = ['--enable-webgl', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])]
const browser = await chromium
  .launch({ args })
  .catch(() => chromium.launch({ args, channel: 'chrome', headless: true }))
const numbers = (s) => s.split(',').map(Number)
let failed = false

async function run([name, width, height, look, theme, lang, page, ...steps]) {
  const phone = width < 500
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: phone ? 2 : 1,
    hasTouch: phone,
    isMobile: phone,
  })
  const device = { look, lang, saved: [], entries: [], ...(theme === '-' ? {} : { theme }) }
  await context.addInitScript((d) => {
    localStorage.setItem('iesora.lang', d.lang)
    localStorage.setItem('iesora.device.v1', JSON.stringify(d))
  }, device)
  const p = await context.newPage()
  p.setDefaultTimeout(6000)
  const errors = new Set()
  p.on('pageerror', (e) => errors.add(e.message))
  p.on('console', (m) => m.type() === 'error' && errors.add(m.text().slice(0, 200)))
  const path = typeof page === 'string' && page.startsWith('/')
  const hash =
    page && !path ? '#' + encodeURIComponent(typeof page === 'string' ? page : JSON.stringify(page)) : ''
  const destination = path ? page : hash ? '/city/' + hash : '/explore/'
  await p.goto(base + destination, { waitUntil: 'load' })
  const ready = /^\/(city|explore)(?:[/?#]|$)/.test(destination)
    ? '.xp-custom'
    : destination.startsWith('/unit')
      ? '.un-gl canvas'
      : 'main'
  await p.waitForSelector(ready, { timeout: 25000 })
  await p.waitForTimeout(3200)
  let n = 0
  const shot = async (fullPage = false) => {
    const file = join(out, `${name}-${n++}.jpg`)
    await p.screenshot({ path: file, quality: 82, type: 'jpeg', fullPage })
    console.log(file)
  }
  for (const step of steps.length ? steps : ['shot']) {
    const at = step.indexOf('='),
      kind = at < 0 ? step : step.slice(0, at),
      v = at < 0 ? '' : step.slice(at + 1)
    if (kind === 'shot') await shot()
    else if (kind === 'full') await shot(true)
    else if (kind === 'wait') await p.waitForTimeout(+v)
    else if (kind === 'click') await p.locator(v).first().click()
    else if (kind === 'hover') await p.locator(v).first().hover()
    else if (kind === 'at') await p.mouse.click(...numbers(v))
    else if (kind === 'dbl') await p.mouse.dblclick(...numbers(v))
    else if (kind === 'right') await p.mouse.click(...numbers(v), { button: 'right' })
    else if (kind === 'tap') await p.touchscreen.tap(...numbers(v))
    else if (kind === 'move') await p.mouse.move(...numbers(v), { steps: 4 })
    else if (kind === 'scroll') await p.mouse.wheel(0, +v)
    else if (kind === 'type') await p.keyboard.type(v)
    else if (kind === 'key') await p.keyboard.press(v)
    else if (kind === 'eval') console.log(name, JSON.stringify(await p.evaluate(v)))
    else if (kind === 'drag') {
      const [x1, y1, x2, y2] = numbers(v)
      await p.mouse.move(x1, y1)
      await p.mouse.down()
      await p.mouse.move(x2, y2, { steps: 12 })
      await p.mouse.up()
    } else throw Error('Unknown step ' + step)
  }
  if (errors.size) console.log(name, 'page errors:', [...errors].slice(0, 5))
  await context.close()
}

const queue = [...jobs]
await Promise.all(
  [1, 2, 3].map(async () => {
    for (let job; (job = queue.shift());)
      await run(job).catch((e) => {
        failed = true
        console.log(job[0], 'FAILED', e.message.split('\n').slice(0, 3).join(' '))
      })
  }),
)
await browser.close()
process.exitCode = failed ? 1 : 0
