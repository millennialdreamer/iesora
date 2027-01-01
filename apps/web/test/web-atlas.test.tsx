import { afterEach, beforeEach, test, expect, vi } from 'vitest'
import { cleanup, render, fireEvent, screen, waitFor, within, configure } from '@testing-library/react'
import { createApi, rankHomes, translator, yen, type School } from '@iesora/shared'
import { App } from '../src/App'
import { readBox, comparison, compareKey } from '../src/atlas/query'

configure({ asyncUtilTimeout: 6000 })
const t = translator('zh')
const api = createApi(import.meta.env.VITE_API_URL)
const title = (p: { title: string; monthly: number }) => p.title + ' · ' + yen(p.monthly) + '/月'
const search = () => new URLSearchParams(location.search)
const btn = (name: string | RegExp) => screen.findByRole('button', { name })
function show(path: string) {
  history.replaceState(null, '', path)
  render(<App />)
}
async function sample() {
  const school = (await api.all<School>('/schools')).find((s) => s.nameZh === '早稻田大学')!
  const items = await api.properties({ schoolId: school.id, rentMax: 80000, tripMax: 30 })
  const homes = rankHomes(items, { initialMax: 270000 })
  return { school, homes, fit: homes.fit[0]!, next: homes.over[0]! }
}
beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  vi.stubGlobal('scrollTo', vi.fn())
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  // Give the actual Leaflet viewport geometry without requesting external tiles in jsdom.
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
    return this.classList.contains('am-base') ? 840 : 0
  })
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) {
    return this.classList.contains('am-base') ? 740 : 0
  })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
test('Desktop map · prices, card hover and click, budget relaxation and reload use the same homes', async () => {
  const { school, fit, next, homes } = await sample()
  show('/rent')
  const marker = await btn(title(fit))
  expect(search().get('schoolId')).toBe(school.id)
  expect(marker.getAttribute('aria-pressed')).toBe('true')
  const otherTitle = title(next) + ' 入住费超 ' + yen(next.initialTotal! - 270000)
  const row = document.querySelector('[data-card="' + next.id + '"]')!
  fireEvent.mouseEnter(row)
  expect((await btn(otherTitle)).getAttribute('aria-pressed')).toBe('true')
  fireEvent.mouseLeave(row)
  expect((await btn(title(fit))).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(await btn(otherTitle))
  expect(search().get('pick')).toBe(next.id)
  expect(row.classList.contains('chosen')).toBe(true)
  fireEvent.click(await btn('入住费用'))
  expect(search().get('price')).toBe('initial')
  expect(
    (
      await btn(
        next.title + ' · ' + yen(next.initialTotal!) + ' 入住费超 ' + yen(next.initialTotal! - 270000),
      )
    ).getAttribute('aria-pressed'),
  ).toBe('true')
  fireEvent.click(await btn(/入住预算加/))
  expect(search().get('initialMax')).toBe(String(homes.nextMax))
  expect(search().get('pick')).toBe(next.id)
  const target = next.title + ' · ' + yen(next.initialTotal!)
  await btn(target)
  const prior = location.pathname + location.search
  cleanup()
  show(prior)
  await btn(target)
  expect(search().get('initialMax')).toBe(String(homes.nextMax))
  fireEvent.click(await btn('查看费用明细'))
  const dialog = await screen.findByRole('dialog')
  await within(dialog).findByText(yen(next.initialTotal!))
  expect(dialog.querySelector('form,input[type=submit],a[href$="/apply"]')).toBeNull()
  fireEvent.click(within(dialog).getByRole('button', { name: t('close') }))
  expect(location.pathname + location.search).toBe(prior)
})
test('Desktop map · zoom is tentative, explicit area, reset and clear all are reversible', async () => {
  show('/rent')
  // The first visit fills in its own conditions, and the map then fits the homes once.
  await waitFor(() => expect(search().get('schoolId')).toBeTruthy())
  await waitFor(() => expect(document.querySelector('[data-card]')).toBeTruthy())
  fireEvent.click(await btn('放大'))
  expect(search().get('box')).toBeNull()
  fireEvent.click(await btn('搜索此区域'))
  const bounds = readBox(search().get('box'))
  expect(bounds).toBeDefined()
  expect(bounds!.north).toBeGreaterThan(bounds!.south)
  fireEvent.click(await btn('清除区域'))
  expect(search().get('box')).toBeNull()
  fireEvent.click(await btn('展开地图'))
  expect(search().get('view')).toBe('full')
  fireEvent.click(await btn('图层'))
  fireEvent.click(await btn('校园步行圈'))
  expect((await btn('校园步行圈')).getAttribute('aria-pressed')).toBe('true')
  fireEvent.keyDown(window, { key: 'Escape' })
  await waitFor(() => expect(search().get('view')).toBe('map'))
  fireEvent.click(await btn(t('reset')))
  expect(search().get('schoolId')).toBeNull()
  await waitFor(() => expect(document.querySelectorAll('[data-card]').length).toBeGreaterThan(3))
  expect((await btn('通学时间 ' + t('any'))).getAttribute('data-on')).toBe('false')
  expect(readBox('35,139,35,139')).toBeUndefined()
  expect(readBox('a,b,c,d')).toBeUndefined()
})
test('Public comparison · IDs only, actual price deltas, unlisted rows and text fallback', async () => {
  const { school, fit, next } = await sample()
  const id = '00000000-0000-4000-8000-000000000000'
  const selected = [fit.id, next.id, id]
  expect(comparison('bad,' + fit.id + ',' + selected.join(','))).toEqual(selected)
  show('/compare?ids=' + selected.join(',') + '&schoolId=' + school.id)
  await screen.findByText('房源暂不可用')
  await screen.findByText(yen(fit.initialTotal!))
  await screen.findByText(yen(next.initialTotal!))
  expect(screen.getByText(/每月少付|每月多付/).textContent).toContain(
    yen(Math.abs(next.monthly - fit.monthly)),
  )
  fireEvent.click(screen.getByRole('button', { name: '移出对比 ·' }))
  fireEvent.click(await btn('复制对比文字'))
  const area = (await screen.findByRole('textbox')) as HTMLTextAreaElement
  expect(area.value).toContain(fit.title)
  expect(area.value).toContain(next.title)
  expect(area.value).not.toContain(fit.id)
  expect(area.value).not.toContain('http')
  expect(sessionStorage.getItem(compareKey)).toBe('')
})
test('Station search · choose exact station instead of a campus alias, then restore a school and more filters', async () => {
  const { school } = await sample()
  show('/rent')
  fireEvent.click(await btn(school.nameZh))
  let dialog = within(await screen.findByRole('dialog'))
  const input = dialog.getByRole('searchbox')
  fireEvent.change(input, { target: { value: '高田马场' } })
  fireEvent.submit(input.closest('form')!)
  expect(search().get('stationId')).toBeTruthy()
  expect(search().get('campusMax')).toBeNull()
  await waitFor(() => expect(document.querySelectorAll('[data-card]').length).toBeGreaterThan(0))
  fireEvent.click(await btn('更多筛选'))
  dialog = within(await screen.findByRole('dialog'))
  fireEvent.change(dialog.getByLabelText(t('school')), { target: { value: school.id } })
  fireEvent.change(dialog.getByRole('spinbutton', { name: '到校步行' }), { target: { value: '20' } })
  fireEvent.click(dialog.getByLabelText(t('studentOk')))
  fireEvent.click(dialog.getByRole('button', { name: /^看 \d+ 套$/ }))
  expect(search().get('schoolId')).toBe(school.id)
  expect(search().get('stationId')).toBeTruthy()
  expect(search().get('campusMax')).toBe('20')
  expect(search().get('tags')).toContain('studentOk')
})

test('First visit · a home opened while the default filters are pending is not pulled back', async () => {
  const { next } = await sample()
  show('/rent')
  // The address has moved on, but the page has not been told yet when the filters are written.
  history.pushState({}, '', '/rent/' + next.id)
  await screen.findByRole('heading', { name: next.title })
  expect(location.pathname).toBe('/rent/' + next.id)
})
test('Detail · open a non-active card, preserve selection on return and sort, keep totals and map in sync', async () => {
  const { next } = await sample()
  show('/rent')
  const card = await screen.findByRole('link', { name: '查看房源详情 · ' + next.title })
  await waitFor(() => expect(search().get('initialMax')).toBe('270000'))
  fireEvent.click(card)
  await screen.findByRole('heading', { name: next.title })
  const back = screen.getByRole('link', { name: t('back') })
  const previous = new URL(back.getAttribute('href')!, location.href)
  expect(previous.searchParams.get('pick')).toBe(next.id)
  expect(previous.searchParams.get('initialMax')).toBe('270000')
  expect(document.querySelector('.price strong')?.textContent).toBe(yen(next.monthly))
  await waitFor(() => expect(document.querySelector('.quote b')?.textContent).toBe(yen(next.initialTotal!)))
  const detail = await api.detail(next.id)
  expect(detail.property.initialTotal).toBe(detail.costs.total)
  expect(detail.property.unconfirmedCount).toBe(detail.costs.unconfirmed.length)
  const map = await screen.findByRole('region', { name: '房源地图' })
  await waitFor(() =>
    expect(document.querySelector('.am-pin')?.getAttribute('title')?.trim()).toBe(title(next)),
  )
  fireEvent.click(await btn('展开地图'))
  expect(document.querySelector('.mapbox.am-big .am-base')).toBe(map)
  fireEvent.click(await btn('退出全图'))
  expect(document.querySelector('.mapbox .am-base')).toBe(map)
  fireEvent.click(screen.getByRole('link', { name: t('back') }))
  expect(
    (await btn(title(next) + ' 入住费超 ' + yen(next.initialTotal! - 270000))).getAttribute('aria-pressed'),
  ).toBe('true')
  fireEvent.change(screen.getByLabelText(t('sort')), { target: { value: 'rentAsc' } })
  await waitFor(() =>
    expect(document.querySelector('.at-card.chosen')?.getAttribute('data-card')).toBe(next.id),
  )
  expect(search().get('sort')).toBe('rentAsc')
})
test('Leaflet · when street tiles fail, keep interactive prices and area search, then retry', async () => {
  const { fit } = await sample()
  show('/rent')
  await btn(title(fit))
  const tiles = () => [...document.querySelectorAll('.am-base img.leaflet-tile')]
  expect(tiles().length).toBeGreaterThan(0)
  for (const tile of tiles()) fireEvent.error(tile)
  const retry = await btn('街道图未加载 · 重试')
  expect(document.querySelector('.atlas-map')?.getAttribute('data-layer')).toBe('error')
  expect((await btn(title(fit))).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(retry)
  for (const tile of tiles()) fireEvent.load(tile)
  await waitFor(() =>
    expect(document.querySelector('.atlas-map')?.getAttribute('data-layer')).toBe('tiles'),
  )
  expect(screen.queryByText('街道图未加载 · 重试')).toBeNull()
  fireEvent.click(await btn('放大'))
  expect(await btn('搜索此区域')).toBeTruthy()
})

test('Expo native embed · the Android and iOS message targets accept a full frame and send only map events', async () => {
  const { default: Embed } = await import('../src/atlas/MapEmbed')
  const { makeFrame } = await import('@iesora/shared')
  const { school, homes, fit, next } = await sample()
  const postMessage = vi.fn()
  const state = makeFrame(
    {
      properties: homes.visible,
      school,
      selected: fit.id,
      mode: 'monthly',
      expanded: false,
      budget: { initialMax: 270000 },
    },
    'zh',
  )
  window.ReactNativeWebView = { postMessage }
  try {
    render(<Embed />)
    expect(postMessage).toHaveBeenCalledWith(JSON.stringify({ action: 'ready', partial: true }))
    fireEvent(document, new MessageEvent('message', { data: '{malformed' }))
    expect(document.querySelector('.am-base')).toBeNull()
    // Native Android dispatches to document. iOS dispatches to window.
    fireEvent(document, new MessageEvent('message', { data: JSON.stringify({ ...state, revision: 11 }) }))
    expect((await btn(title(fit))).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(await btn(title(next) + ' 入住费超 ' + yen(next.initialTotal! - 270000)))
    expect(JSON.parse(postMessage.mock.calls.at(-1)![0])).toEqual({ action: 'select', id: next.id })
    fireEvent(
      window,
      new MessageEvent('message', {
        data: JSON.stringify({
          type: 'iesora.map/change/1',
          revision: 11,
          mode: 'initial',
          selected: next.id,
        }),
      }),
    )
    expect(
      (
        await btn(
          next.title + ' · ' + yen(next.initialTotal!) + ' 入住费超 ' + yen(next.initialTotal! - 270000),
        )
      ).getAttribute('aria-pressed'),
    ).toBe('true')
    fireEvent.click(await btn('展开地图'))
    expect(JSON.parse(postMessage.mock.calls.at(-1)![0])).toEqual({ action: 'expand' })
    fireEvent.click(await btn('放大'))
    fireEvent.click(await btn('搜索此区域'))
    expect(JSON.parse(postMessage.mock.calls.at(-1)![0])).toMatchObject({
      action: 'area',
      bounds: { west: expect.any(Number), north: expect.any(Number) },
    })
  } finally {
    delete window.ReactNativeWebView
  }
})

test('One sentence · every understood condition is shown, counted and can be removed on its own', async () => {
  show('/rent?view=map')
  fireEvent.click(await btn('学校、车站，或一句话'))
  const dialog = within(await screen.findByRole('dialog'))
  fireEvent.change(dialog.getByRole('searchbox'), {
    target: { value: '早稻田附近，月付8万内，不要保证人' },
  })
  const suggestion = await dialog.findByRole('button', { name: /按这些条件找/ })
  const promised = Number(/(\d+) 套$/.exec(suggestion.textContent!)![1])
  fireEvent.click(suggestion)
  expect(search().get('rentMax')).toBe('80000')
  expect(search().get('tags')).toBe('noGuarantor')
  await waitFor(() => expect(document.querySelectorAll('[data-card]').length).toBe(promised))
  fireEvent.click(await btn('去掉：月付 ≤ ¥80,000'))
  expect(search().get('rentMax')).toBeNull()
  expect(search().get('tags')).toBe('noGuarantor')
  expect(search().get('schoolId')).toBeTruthy()
})
test('No match · suggestions are counted and really lead to homes', async () => {
  show('/rent?view=map&walkMax=3&rentMax=60000&tags=petsOk')
  await screen.findByText(t('noMatch'))
  const idea = document.querySelector<HTMLButtonElement>('.at-relax button')!
  const promised = Number(/多 (\d+) 套/.exec(idea.textContent!)![1])
  expect(promised).toBeGreaterThan(0)
  fireEvent.click(idea)
  await waitFor(() => expect(document.querySelectorAll('[data-card]').length).toBe(promised))
})
test('Hide a home · gone from list and map, a reason can be added, and it can be restored', async () => {
  const { fit } = await sample()
  show('/rent')
  fireEvent.click(await btn('不要这套 · ' + fit.title))
  await waitFor(() => expect(document.querySelector('[data-card="' + fit.id + '"]')).toBeNull())
  expect(document.querySelector('[data-home="' + fit.id + '"]')).toBeNull()
  fireEvent.click(await btn('太贵'))
  expect(JSON.parse(localStorage.getItem('iesora.device.v1')!).hidden[fit.id]).toBe('price')
  fireEvent.click(await btn(/全部恢复/))
  await waitFor(() => expect(document.querySelector('[data-card="' + fit.id + '"]')).toBeTruthy())
})
test('Can I rent it · answers mark each home and filter only when asked', async () => {
  show('/rent?view=map')
  fireEvent.click(await btn(/我能不能租/))
  let dialog = within(await screen.findByRole('dialog'))
  fireEvent.click(dialog.getByRole('button', { name: /^看 \d+ 套$/ }))
  expect(search().get('need')).toContain('overseasScreening')
  await waitFor(() => expect(screen.getAllByText('你可以申请').length).toBeGreaterThan(0))
  expect(screen.queryByText(/^要先问/)).toBeNull()
  fireEvent.click(await btn(/我能不能租/))
  dialog = within(await screen.findByRole('dialog'))
  fireEvent.click(dialog.getByRole('checkbox'))
  fireEvent.click(dialog.getByRole('button', { name: /^看 \d+ 套$/ }))
  expect(search().get('need')).toBeNull()
  await waitFor(() => expect(screen.getAllByText(/^要先问/).length).toBeGreaterThan(0))
})
test('One at a time · skipping hides a home, going back restores it, and a kept search is remembered', async () => {
  await sample()
  localStorage.clear()
  show('/rent?rentMax=90000&view=list')
  fireEvent.click(await btn('有新房告诉我'))
  await waitFor(() =>
    expect(JSON.parse(localStorage.getItem('iesora.device.v1')!).searches[0].query).toBe('rentMax=90000'),
  )
  fireEvent.click(await btn('一套一套看'))
  const deck = within(await screen.findByRole('dialog'))
  const hidden = () => Object.keys(JSON.parse(localStorage.getItem('iesora.device.v1')!).hidden)
  const first = deck.getByRole('heading', { level: 3 }).textContent
  fireEvent.click(deck.getByRole('button', { name: '跳过' }))
  await waitFor(() => expect(hidden()).toHaveLength(1))
  expect(deck.getByRole('heading', { level: 3 }).textContent).not.toBe(first)
  fireEvent.click(deck.getByRole('button', { name: '退回上一套' }))
  await waitFor(() => expect(hidden()).toHaveLength(0))
  expect(deck.getByRole('heading', { level: 3 }).textContent).toBe(first)
})
test('Viewing notes · stars, marks and text stay on this device', async () => {
  const { fit } = await sample()
  localStorage.clear()
  show('/rent/' + fit.id + '?note=1')
  fireEvent.click(await btn('打分 4'))
  fireEvent.click(await btn('水压够大'))
  fireEvent.change(await screen.findByRole('textbox', { name: '笔记' }), { target: { value: '热水慢' } })
  const note = JSON.parse(localStorage.getItem('iesora.device.v1')!).notes[fit.id]
  expect([note.stars, note.marks.water, note.text]).toEqual([4, true, '热水慢'])
})
test('Money plan · a longer stay adds renewals, a move-in date prorates month one, and the letter follows the choices', async () => {
  const { fit } = await sample()
  show('/rent/' + fit.id)
  fireEvent.click(await btn('4 年'))
  await screen.findByText('续约费')
  fireEvent.change(screen.getByLabelText('打算哪天入住'), { target: { value: '2027-02-15' } })
  await screen.findByText(/首月住 14 天（共 28 天）/)
  fireEvent.click(await btn('帮我写一段商量价钱的日文'))
  const letter = (await screen.findByRole('textbox', { name: '日本語' })) as HTMLTextAreaElement
  expect(letter.value).toContain(fit.title)
  const picks = within(screen.getByRole('dialog')).getAllByRole('checkbox')
  const before = letter.value
  fireEvent.click(picks[0]!)
  expect(letter.value.length).toBeLessThan(before.length)
})
