import { afterEach, beforeEach, test, expect, vi } from 'vitest'
import { configure, cleanup, render, fireEvent, screen, within, waitFor } from '@testing-library/react'
import { exactHomes, guides, rankHomes, knownInitial, translator } from '@iesora/shared'
import { Context, type Shell } from '../src/state'
import City from '../src/city/City'
import { Experience } from '../src/experience/main'
import { homes, schools, agents, stations, priceSheets, search, sampleApi } from '../src/experience/catalog'
import { sharePath } from '../src/experience/local'
import { compareUrl } from '../src/atlas/query'

configure({ asyncUtilTimeout: 6000 })
const t = translator('zh'),
  first = homes[0]!,
  campus = first.firstSchool!
const button = (name: string | RegExp) => screen.findByRole('button', { name })
function open(path: string) {
  history.replaceState(null, '', path)
  return render(<Experience />)
}
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal('scrollTo', vi.fn())
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.stubGlobal(
    'fetch',
    vi.fn(() => {
      throw Error('Unexpected network call')
    }),
  )
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
    return this.classList.contains('am-base') ? 760 : 0
  })
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) {
    return this.classList.contains('am-base') ? 562 : 0
  })
})
afterEach(() => {
  cleanup()
  const network = vi.mocked(fetch).mock.calls.length
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  expect(network).toBe(0)
})
test('Only fabricated inventory, no IDs, personal records, write client or file handles from development', async () => {
  expect([homes.length, agents.length, schools.length, stations.length]).toEqual([272, 3, 49, 83])
  expect(new Set(homes.map((h) => h.id)).size).toBe(272)
  expect(new Set(homes.map((h) => h.title)).size).toBe(272)
  expect(homes.every((h) => h.tags.includes('foreignerOk'))).toBe(true)
  expect(JSON.stringify(homes)).not.toMatch(/addressFull|userId|@example|phone|licenseFileKey|birthDate/)
  expect(Object.keys(sampleApi).sort()).toEqual([
    'all',
    'around',
    'asset',
    'costs',
    'detail',
    'discover',
    'get',
    'properties',
    'property',
  ])
  await expect(sampleApi.all('/me')).rejects.toThrow()
  expect(knownInitial(homes[1]!)).toBeUndefined()
  expect(priceSheets.get(first.id)?.total).toBe(270300)
  for (const p of homes) {
    const sheet = await sampleApi.costs(p.id)
    expect(sheet.items.reduce((a, b) => a + (b.amount ?? 0), 0)).toBe(p.initialTotal)
    expect(p.rent + p.mgmtFee).toBe(p.monthly)
  }
})
test('Campus search, station, tags, total monthly, size, bounds, incomplete fees and move-in ranking', () => {
  const all = search(new URLSearchParams('rentMax=80000&tripMax=30&schoolId=' + campus.id))
  expect(all.length).toBeGreaterThan(15)
  const curated = new Set(homes.slice(0, 20).map((h) => h.id))
  const found = all.filter((h) => curated.has(h.id))
  const rank = rankHomes(found, { initialMax: 270000 })
  expect(rank.visible.length).toBe(5)
  expect(rank.fit.map((h) => h.title)).toEqual(['铃风公寓', '青空馆', '春山小舍'])
  expect(rankHomes(found, { campusMax: 20 }).visible.map((h) => h.title)).toEqual(['朝凪公寓', '铃风公寓'])
  expect(rank.nextMax).toBe(270300)
  expect(search(new URLSearchParams('q=わせだ')).length).toBeGreaterThan(0)
  expect(search(new URLSearchParams('stationId=' + stations[0]!.id + '&rentMax=79999'))).toHaveLength(0)
  expect(
    search(
      new URLSearchParams(
        'stationId=' + stations[0]!.id + '&tags=noGuarantor,noKeyMoney&sizeMin=23&walkMax=5',
      ),
    )[0]?.id,
  ).toBe(first.id)
  expect(
    rankHomes(homes.slice(0, 20), {
      bounds: { west: 139.719, east: 139.721, south: 35.708, north: 35.7101 },
    }).visible.map((r) => r.id),
  ).toEqual([first.id])
})
test('Share URL allowlist drops activity, notes and untrusted query parameters', () => {
  const q =
    '?token=SECRET&contact=wechat&q=not-a-listing&schoolId=' + campus.id + '&rentMax=80000&view=list'
  expect(sharePath('/rent', q)).not.toMatch(/SECRET|wechat|token|contact|not-a-listing/)
  expect(sharePath('/me', q)).toBe('/')
  expect(sharePath('/rent/' + first.id, q)).toBe('/rent/' + first.id)
  expect(sharePath('/compare', '?ids=' + first.id + ',someone,' + first.id + '&note=personal')).toBe(
    compareUrl([first.id]),
  )
})
test('First page shows the live map, sample homes and school search, and every link stays inside the demo', async () => {
  open('/home')
  expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy()
  await waitFor(() => expect(screen.getAllByRole('button', { name: /¥\d+,000/ }).length).toBeGreaterThan(5))
  expect(document.querySelector('.front-peek')?.getAttribute('href')).toBe('/rent/' + first.id)
  expect(document.querySelectorAll('.homecard').length).toBe(4)
  expect(sharePath('/', '')).toBe('/')
  fireEvent.click(document.querySelectorAll('.story')[1]!)
  expect(location.pathname).toBe('/guide/online-viewing')
  expect(document.querySelector('h1')?.textContent).toBe(guides.zh[1]!.title)
  cleanup()
  open('/home')
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '早稻田大学' } })
  fireEvent.submit(screen.getByRole('search'))
  expect(location.pathname).toBe('/rent')
  expect(new URLSearchParams(location.search).get('q')).toBe('早稻田大学')
})
test('Open the real Leaflet map, budget controls and cost view without a login or fetch', async () => {
  // Open this specific listing rather than relying on the ranking of a changing catalog.
  const sample = homes.find((h) => h.title.includes('铃风公寓') && h.monthly === 75000)!
  open('/rent?schoolId=' + campus.id + '&pick=' + sample.id + '&q=' + encodeURIComponent(sample.title))
  const marker = await button(/铃风公寓.*75,000/)
  expect(marker.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(await button('图层'))
  fireEvent.click(await button('校园步行圈'))
  expect((await button('校园步行圈')).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click((await screen.findAllByRole('button', { name: '查看费用明细' }))[0]!)
  const dialog = await screen.findByRole('dialog')
  expect(dialog.textContent).toContain('257,375')
  expect(dialog.textContent).not.toContain(t('leaseApply'))
})
test('Direct listing, device-only favorite and simulated inquiry persist locally and cannot leak to share link', async () => {
  open('/rent/' + first.id + '/')
  fireEvent.click(await button(/收藏 · 朝凪公寓/))
  fireEvent.click(await button(t('inquire')))
  const note = within(await screen.findByRole('dialog')).getByRole('textbox')
  fireEvent.change(note, { target: { value: 'My local test question' } })
  fireEvent.click(await button('保存模拟咨询'))
  fireEvent.click(await button('查看本机记录'))
  expect(await screen.findByText('My local test question')).toBeTruthy()
  expect(location.href).not.toContain('question')
  cleanup()
  open('/me')
  fireEvent.click(await screen.findByRole('link', { name: '本机记录' }))
  expect(await screen.findByText('My local test question')).toBeTruthy()
  fireEvent.click(await button('删除本机记录'))
  expect(screen.queryByText('My local test question')).toBeNull()
  cleanup()
  open('/me/favorites/')
  expect(await screen.findByText('朝凪公寓')).toBeTruthy()
})
test('Viewing time in JST, no contact data and no side effects on cost view', async () => {
  open('/rent/' + first.id + '/costs/')
  expect(screen.getByText('¥270,300')).toBeTruthy()
  expect(localStorage.length).toBe(0)
  cleanup()
  open('/rent/' + first.id)
  fireEvent.click(await button(t('reserve')))
  fireEvent.click(await button('15:00'))
  expect(document.querySelector('input[type=tel],input[type=email]')).toBeNull()
  fireEvent.click(await button(/^保存模拟预约.* 15:00$/))
  fireEvent.click(await button('查看本机记录'))
  expect(await screen.findByText(/15:00 JST/)).toBeTruthy()
})
test('Cold comparison and disabled storage keep browsing available', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw Error('disabled')
  })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw Error('disabled')
  })
  open(compareUrl([first.id, homes[1]!.id], campus.id))
  await waitFor(() =>
    expect(document.querySelectorAll('.at-compare-grid a').length).toBeGreaterThanOrEqual(2),
  )
  cleanup()
  open('/rent')
  const card = await button('收藏 · 铃风公寓')
  fireEvent.click(card)
  await waitFor(() => expect(card.getAttribute('aria-pressed')).toBe('true'))
})
test('Four appearances switch at once, are remembered, and carry the same homes', async () => {
  open('/home')
  const heading = () => document.querySelector('h1')?.textContent
  const seen = new Set([heading()])
  for (const [name, look] of [
    ['晴间志', 'a'],
    ['晴窗东京', 'c'],
    ['通学线', 'd'],
  ] as const) {
    // The desktop bar and the phone bar each have the switch.
    fireEvent.click((await screen.findAllByRole('button', { name: '换外观' }))[0]!)
    fireEvent.click(await button(new RegExp(name)))
    await waitFor(() => expect(document.documentElement.dataset.look).toBe(look))
    expect(JSON.parse(localStorage.getItem('iesora.device.v1')!).look).toBe(look)
    seen.add(heading())
    expect(document.querySelectorAll('.homecard').length).toBe(4)
  }
  expect(seen.size).toBe(4)
  cleanup()
  open('/rent/' + first.id)
  expect(await screen.findByRole('heading', { name: first.title })).toBeTruthy()
  expect(document.documentElement.dataset.look).toBe('d')
  expect(await screen.findByText('太阳几点照进来')).toBeTruthy()
})
test('2.0 renderer regression · conditions, near misses, suggestions and share hashes', async () => {
  // Exercise the retired renderer directly. Public city bookmarks now enter Explore.
  history.replaceState(null, '', '/city')
  render(
    <Context.Provider value={{ lang: 'zh', t, changeLang: vi.fn() } as unknown as Shell}>
      <City />
    </Context.Provider>,
  )
  await screen.findByRole('button', { name: /套房源/ }, { timeout: 8000 })
  const score = () =>
    screen.getByRole('button', { name: /^[\d,]+\s*(符合|套房源)$/ }).textContent!.replace(/[^\d]/g, '')
  expect(score()).toBe('9000')
  expect(document.documentElement.dataset.theme).toBe('light')
  const box = screen.getByRole('combobox', { name: '搜索' })
  fireEvent.focus(box)
  fireEvent.change(box, { target: { value: '到新宿30分钟直达 8万以内 步行5分' } })
  fireEvent.keyDown(box, { key: 'Enter' })
  expect(await button('新宿')).toBeTruthy()
  await waitFor(() => expect(Number(score())).toBeLessThan(1000))
  // The number counts down to its place.
  await new Promise((done) => setTimeout(done, 900))
  const before = Number(score())
  expect(before).toBeGreaterThan(100)
  await waitFor(() => expect(location.hash).toContain('budget'))
  const more = await button(/^预算到 9万\s*\+\d+$/),
    gain = Number(more.textContent!.match(/\+(\d+)/)![1])
  fireEvent.click(more)
  await waitFor(() => expect(Number(score())).toBe(before + gain))
  fireEvent.click(screen.getByRole('button', { name: /^房子$/ }))
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^钢筋混凝土/ }))
  await waitFor(() => expect(Number(score())).toBeLessThan(before + gain))
  // The map goes to the best home by itself.
  const card = () => screen.getByRole('complementary', { name: '房源' })
  await waitFor(() => expect(card().textContent).toContain('最划算的一套'), { timeout: 3000 })
  fireEvent.click(screen.getByRole('button', { name: /^[\d,]+\s*相对符合$/ }))
  const rows = await screen.findByRole('region', { name: '房源列表' })
  await waitFor(() => expect(rows.querySelectorAll('.cy-item').length).toBeGreaterThan(5))
  for (const row of rows.querySelectorAll('.cy-item')) expect(row.querySelector('[data-bad]')).toBeTruthy()
  fireEvent.click(within(rows).getByRole('tab', { name: /^不符合/ }))
  await waitFor(() => expect(rows.querySelector('.cy-item')?.getAttribute('data-fit')).toBe('0'))
  fireEvent.click(within(rows).getByRole('tab', { name: /^相对符合/ }))
  await waitFor(() => expect(rows.querySelector('.cy-item')?.getAttribute('data-fit')).toBe('1'))
  fireEvent.click(rows.querySelector('.cy-item')!)
  await waitFor(() => expect(card().dataset.state).toBe('1'))
  fireEvent.click(within(card()).getByRole('button', { name: /放宽到它/ }))
  await waitFor(() => expect(card().dataset.state).toBe('2'))
  fireEvent.doubleClick(card())
  await waitFor(() => expect(location.pathname).toBe('/unit'))
  cleanup()
  render(<Experience />)
  expect(await screen.findByText('太阳几点照进来')).toBeTruthy()
  expect(screen.getByText('房间怎么摆')).toBeTruthy()
  expect(location.pathname).toMatch(/^\/(?:listing|rent)/)
})

test('3.0 · Home and the saved map use the same 1,000 samples. Pricing and local chat never make an API request', async () => {
  const { homes: rows } = await sampleApi.discover()
  expect(new Set(rows.map((x) => x.id)).size).toBe(1000)
  open('/')
  await screen.findByRole('button', { name: '为你推荐' })
  expect(document.querySelector('.iv-nav nav')!.querySelectorAll('a')).toHaveLength(4)
  const saveButtons = await screen.findAllByRole('button', { name: '收藏' })
  fireEvent.click(saveButtons[0]!)
  fireEvent.click(saveButtons[1]!)
  expect(document.querySelectorAll('.iv-heart[aria-pressed=true]')).toHaveLength(2)
  const href = document.querySelector('.iv-feature .iv-desc')!.getAttribute('href')!
  const id = href.split('/').pop()!
  const selected = rows.find((x) => x.id === id)!
  expect(selected).toBeDefined()
  cleanup()
  open('/me/favorites')
  expect(await screen.findByText(selected.title)).toBeTruthy()
  expect(document.querySelectorAll('.iv-compact .iv-small')).toHaveLength(2)
  fireEvent.click(await screen.findByRole('link', { name: '全部显示在地图' }))
  expect(await button('查看全部')).toBeTruthy()
  await waitFor(() => expect(document.querySelectorAll('.xp-price,.xp-heart')).toHaveLength(2))
  expect(document.querySelectorAll('.xp-price svg,.xp-heart svg')).toHaveLength(2)
  fireEvent.click(await button('入住费用'))
  await waitFor(() =>
    expect(document.querySelector('.xp-price[aria-pressed=true]')?.getAttribute('aria-label')).toContain(
      knownInitial(selected)?.toLocaleString(),
    ),
  )
  cleanup()
  open('/messages?home=' + id)
  const composer = await screen.findByRole('textbox')
  fireEvent.change(composer, { target: { value: 'local sample chat 3.0' } })
  fireEvent.click(await button('保存'))
  await screen.findByText('local sample chat 3.0')
  expect(sharePath(location.pathname, location.search)).toBe('/')
  cleanup()
  open('/messages')
  expect(await screen.findByText('local sample chat 3.0')).toBeTruthy()
}, 25000)
test('3.0 · public monthly + move-in budgets, tagged homes and preferences persist on this device', async () => {
  open('/')
  fireEvent.click(await button('筛选'))
  fireEvent.change(await screen.findByLabelText('月支出上限'), { target: { value: '65500' } })
  fireEvent.change(await screen.findByLabelText('入住总额上限'), { target: { value: '180000' } })
  fireEvent.click(await button('免礼金'))
  fireEvent.click(await button('查看房源'))
  const check = async () => {
    await waitFor(() => expect(document.querySelectorAll('.iv-desc').length).toBeGreaterThan(0))
    for (const node of document.querySelectorAll('.iv-desc')) {
      const p = await sampleApi.property(node.getAttribute('href')!.split('/').pop()!)
      expect(p.tags).toContain('noKeyMoney')
      expect(p.monthly).toBeLessThanOrEqual(65500)
      expect(knownInitial(p)).toBeLessThanOrEqual(180000)
    }
  }
  await check()
  cleanup()
  open('/')
  await check()
}, 18000)

test('City bookmarks open the unified map, preserve the device search and never expose private links', async () => {
  const { homes: all } = await sampleApi.discover()
  localStorage.setItem(
    'iesora.device.v1',
    JSON.stringify({
      discovery: { size: 33 },
      pins: [{ id: 'home', lat: 35.7, lng: 139.7, name: 'Private' }],
    }),
  )
  const hash = encodeURIComponent(
    JSON.stringify({
      walk: 8,
      layouts: ['1K', '1DK'],
      floor: 2,
      faces: ['S'],
      extras: ['nokey', 'aircon'],
      near: ['park'],
    }),
  )
  open('/city#' + hash)
  await waitFor(() => expect(location.pathname).toBe('/explore/'))
  await button('自定义高亮')
  const expected = exactHomes(all, {
    walk: 8,
    layouts: ['1K', '1DK'],
    floor: 2,
    faces: ['S'],
    tags: ['noKeyMoney'],
    extras: ['aircon'],
    near: ['park'],
  })
  expect(document.querySelector('.iv-maprow')?.textContent).toContain(expected.length.toLocaleString())
  expect(location.hash).toBe('')
  expect(location.search).toBe('')
  // The current history entry is the only carrier of an imported search, even on a fresh mount.
  cleanup()
  render(<Experience />)
  await button('自定义高亮')
  expect(document.querySelector('.iv-maprow')?.textContent).toContain(expected.length.toLocaleString())
  expect(JSON.parse(localStorage.getItem('iesora.device.v1')!).discovery).toEqual({ size: 33 })
  expect(document.querySelector('.cy')).toBeNull()
  fireEvent.click(await button('筛选'))
  expect(screen.queryByText('多地通勤与城市地图')).toBeNull()
  expect(await screen.findByRole('button', { name: '户型与楼栋' })).toBeTruthy()
  expect(sharePath('/explore', '')).not.toContain('Private')
})
test('Third map control shows only one temporary match, list and map agree, prices bring everything back', async () => {
  const { homes: all } = await sampleApi.discover()
  const saved = { size: 21 }
  localStorage.setItem('iesora.device.v1', JSON.stringify({ discovery: saved }))
  open('/explore')
  const previous = exactHomes(all, saved)
  const count = () => document.querySelector('.iv-maprow small')?.textContent?.replace(/\D/g, '')
  await button('自定义高亮')
  const before = document.querySelector('.iv-active h3')?.textContent
  expect(count()).toBe(String(previous.length))
  fireEvent.click(await button('自定义高亮'))
  fireEvent.click(await button('免礼金'))
  fireEvent.click(await button('只看符合的房源'))
  const filtered = previous.filter((p) => p.tags.includes('noKeyMoney'))
  await waitFor(() => expect(count()).toBe(String(filtered.length)))
  const valid = new Set(filtered.map((p) => p.id))
  for (const a of document.querySelectorAll('.iv-rail a.iv-image'))
    expect(valid.has(a.getAttribute('href')!.split('/').at(-1)!)).toBe(true)
  expect(document.querySelector('.xp-custom')?.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(await button('自定义高亮'))
  fireEvent.click(await button('户型与楼栋'))
  fireEvent.change(screen.getByLabelText('最低楼层'), { target: { value: '4' } })
  fireEvent.click(await button('只看符合的房源'))
  await waitFor(() => expect(count()).toBe(String(previous.filter((p) => p.floor >= 4).length)))
  expect(JSON.parse(localStorage.getItem('iesora.device.v1')!).discovery).toEqual(saved)
  expect(JSON.parse(localStorage.getItem('iesora.device.v1')!).spotlight).toEqual({ floor: 4 })
  fireEvent.click(await button('入住费用'))
  await waitFor(() => expect(count()).toBe(String(previous.length)))
  expect(document.querySelector('.iv-active h3')?.textContent).toBe(before)
  expect(document.querySelector('.xp-custom')?.getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(await button('自定义高亮'))
  fireEvent.change(screen.getByLabelText('最低楼层'), { target: { value: '200' } })
  fireEvent.click(await button('只看符合的房源'))
  await waitFor(() => expect(count()).toBe('0'))
  expect(document.querySelectorAll('.iv-small,.xp-price,.xp-heart').length).toBe(0)
  fireEvent.click(await button('月支出'))
  await waitFor(() => expect(count()).toBe(String(previous.length)))
}, 30000)
test('Grouped filter changes travel, surroundings and dwelling together, dismissing a draft keeps the old choices', async () => {
  const { homes: all } = await sampleApi.discover()
  open('/')
  fireEvent.click(await button('筛选'))
  fireEvent.click(await button('户型与楼栋'))
  fireEvent.click(await button('1K'))
  fireEvent.click(await button('1LDK'))
  fireEvent.change(screen.getByLabelText('最低楼层'), { target: { value: '2' } })
  fireEvent.click(await button('朝向与景观'))
  fireEvent.click(await button('南'))
  fireEvent.click(await button('周边与环境'))
  fireEvent.click(await button(/公园 ≤400m/))
  fireEvent.click(await button('查看房源'))
  const f = { layouts: ['1K', '1LDK'], floor: 2, faces: ['S'] as 'S'[], near: ['park'] as 'park'[] }
  const expected = exactHomes(all, f)
  expect(expected.length).toBeGreaterThan(0)
  await waitFor(() =>
    expect(document.querySelector('.iv-intro span')?.textContent).toContain(
      expected.length.toLocaleString(),
    ),
  )
  expect(JSON.parse(localStorage.getItem('iesora.device.v1')!).discovery).toEqual(f)
  fireEvent.click(await button('筛选'))
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '清空' }))
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '关闭' }))
  expect(JSON.parse(localStorage.getItem('iesora.device.v1')!).discovery).toEqual(f)
}, 20000)

test('3.1 · 0547 opens from a share link, saves locally without graphics hardware and resumes after reload', async () => {
  const id = '1e503000-0000-4000-8000-000000000547'
  const page = '/listing/?id=' + id
  const app = open(page + '&studio=1')
  await screen.findByText('3D 暂不可用，已切换到平面布置')
  expect(screen.getByRole('dialog', { name: '房间怎么摆' })).toBeTruthy()
  fireEvent.click(await button('雨夜台灯'))
  expect(await screen.findByText('20:30')).toBeTruthy()
  fireEvent.click(await button('保存并收藏'))
  await screen.findByText('已保存到本机并收藏房源')
  const saved = JSON.parse(localStorage.getItem('iesora.device.v1')!).studios['guest/' + id]
  expect(saved.weather).toBe('rain')
  expect(saved.ceiling).toBe(false)
  expect(saved.items.filter((p: { light?: boolean }) => p.light === true)).toHaveLength(1)
  fireEvent.click(await button('返回房源'))
  expect(location.search).toBe('?id=' + id)
  app.unmount()
  open(page)
  fireEvent.click(await button('继续我的布置'))
  expect(await screen.findByText('20:30')).toBeTruthy()
})
