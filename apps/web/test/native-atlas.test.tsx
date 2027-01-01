import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import {
  createApi,
  matchHomes,
  rankHomes,
  translator,
  yen,
  type AtlasEvent,
  type Property,
  type School,
} from '@iesora/shared'

// The HTTP client, Expo forms, RN Web renderer and iframe message handling stay real.
vi.mock('react-native-safe-area-context', async () => {
  const { View } = await import('react-native')
  return { SafeAreaProvider: View, SafeAreaView: View }
})
vi.mock('@expo/vector-icons/Ionicons', () => ({ default: () => null }))
vi.mock('expo-secure-store', () => ({}))
vi.mock('expo-font', () => ({ useFonts: () => [true] }))
vi.mock('expo-document-picker', () => ({}))
vi.mock('expo-file-system', () => ({}))
vi.mock('react-native-svg', () => ({ SvgXml: () => null }))
vi.mock('react-native-webview', () => ({ WebView: () => null }))

configure({ asyncUtilTimeout: 5000 })
const api = createApi(import.meta.env.VITE_API_URL)
const t = translator('zh')
const button = (name: string | RegExp) => screen.findByRole('button', { name })
const click = async (name: string | RegExp) => fireEvent.click(await button(name))
const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
const copy = vi.fn(async (_url: string) => {})
const send = (event: AtlasEvent) => {
  const frame = screen.getByTitle(t('map')) as HTMLIFrameElement
  fireEvent(
    window,
    new MessageEvent('message', {
      origin: new URL(frame.src).origin,
      source: frame.contentWindow,
      data: JSON.stringify(event),
    }),
  )
}

async function start() {
  const { default: App } = await import('../../mobile/App')
  const schools = await api.all<School>('/schools')
  const school = schools.find((s) => s.nameJa === '早稲田大学')!
  const rows = matchHomes(await api.all<Property>('/properties?mode=all&limit=50'), {
    schools: [school],
    rentMax: 80000,
    tripMax: 30,
  })
  const homes = rankHomes(rows, { initialMax: 270000 })
  expect(homes.fit.length).toBeGreaterThan(0)
  expect(homes.over.length).toBeGreaterThan(0)
  render(<App />)
  await button(homes.fit[0]!.title)
  send({ action: 'ready' })
  return { homes, school, schools }
}

beforeEach(() => {
  history.replaceState(null, '', '/?tab=rentals')
  sessionStorage.clear()
  localStorage.clear()
  window.scrollTo = vi.fn()
  vi.stubGlobal('__DEV__', true)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copy } })
})
afterEach(() => {
  cleanup()
  if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
  else Reflect.deleteProperty(navigator, 'clipboard')
  copy.mockClear()
  vi.unstubAllGlobals()
})

test('Expo atlas · marker selection, read-only costs, exact next limit and reversible map bounds', async () => {
  const { homes, school } = await start()
  const lead = homes.fit[0]!
  const next = homes.over[0]!
  expect(screen.getByText(school.nameZh)).toBeTruthy()
  expect(screen.getByText(yen(lead.monthly))).toBeTruthy()
  expect(screen.getByText(yen(270000 - lead.initialTotal!))).toBeTruthy()
  await click('查看费用明细')
  await screen.findByText(t('readOnly'))
  const rent = await screen.findByText(t('firstRent'))
  expect(rent.parentElement?.textContent).toContain(yen(lead.rent))
  const sum = await screen.findByText(t('initial'))
  expect(sum.parentElement?.textContent).toContain(yen(lead.initialTotal!))
  expect(screen.queryByText(t('leaseApply'))).toBeNull()
  await click(t('close'))
  send({ action: 'expand' })
  expect(screen.queryByText(lead.title)).toBeNull()
  send({ action: 'select', id: next.id })
  await button(next.title)
  expect(screen.getByText(yen(homes.nextMax! - 270000))).toBeTruthy()
  await click(/入住预算加/)
  await screen.findByText(homes.fit.length + homes.nextCount + ' 套符合预算')
  expect(screen.getByText(yen(0))).toBeTruthy()
  send({
    action: 'area',
    bounds: {
      south: lead.lat - 0.00001,
      north: lead.lat + 0.00001,
      west: lead.lng - 0.00001,
      east: lead.lng + 0.00001,
    },
  })
  await button(lead.title)
  expect(screen.getByText('1 套符合预算')).toBeTruthy()
  send({ action: 'area' })
  await screen.findByText(homes.fit.length + homes.nextCount + ' 套符合预算')
})

test('Expo atlas · list selection, three public IDs in comparison link and separate pending-cost homes', async () => {
  const { homes, school } = await start()
  const picks = homes.visible.slice(0, 3)
  expect(picks).toHaveLength(3)
  await click('加入对比 · ' + picks[0]!.title)
  await click(t('list'))
  for (const p of picks.slice(1)) await click('加入对比 · ' + p.title)
  await click('对比 3/3')
  await screen.findByText('也显示相同的', { exact: false })
  expect(screen.getAllByText(/最好/).length).toBeGreaterThan(0)
  await click('分享给家人')
  await waitFor(() => expect(copy).toHaveBeenCalledTimes(1))
  const url = new URL(copy.mock.calls[0]![0])
  expect(url.pathname).toBe('/compare')
  expect([...url.searchParams.entries()]).toEqual([
    ['ids', picks.map((p) => p.id).join(',')],
    ['schoolId', school.id],
  ])
  await click('分享对比文字')
  await waitFor(() => expect(copy).toHaveBeenCalledTimes(2))
  const note = copy.mock.calls[1]![0]
  expect(note).toContain('月支出含管理费')
  expect(note).toContain('到校步行估算')
  for (const p of picks) {
    expect(note).toContain(p.title)
    expect(note).not.toContain(p.id)
  }
  await click(t('close'))
  await click(t('filter'))
  await click(t('reset'))
  const all = await api.all<Property>('/properties?mode=all&limit=50')
  const other = all.find((p) => !picks.some((x) => x.id === p.id))!
  const pending = rankHomes(all, {}).unknown
  expect(pending.length).toBeGreaterThan(0)
  await screen.findByText(pending.length + ' 套费用待确认')
  await click('加入对比 · ' + other.title)
  await screen.findByText(/最多对比 3 套/)
  await click('地图定位 · ' + pending[0]!.title)
  await screen.findByText('入住费用待确认')
  expect(screen.queryByText(/入住预算还剩/)).toBeNull()
})

test('Expo atlas · changing school keeps edited limits, plaza stays reachable', async () => {
  const { school, schools } = await start()
  const other = schools.find((s) => s.id !== school.id)!
  await click(/月支出 ≤/)
  await click('10 万')
  await click(/^看 \d+ 套$/)
  await click(t('searchHint'))
  fireEvent.change(await screen.findByLabelText(t('searchHint'), { selector: 'input' }), {
    target: { value: other.nameJa },
  })
  fireEvent.click(await screen.findByText(other.nameZh))
  await button('月支出 ≤ 10 万')
  await button('入住 ≤ 27 万')
  await button('通学 ≤ 30 分')
  expect(screen.getByText(other.nameZh)).toBeTruthy()
  await click(t('home'))
  await screen.findByRole('heading', { name: /找一间，\s*有太阳的房/ })
  await click('地图找房')
  await button('月支出 ≤ 10 万')
  expect(screen.getByText(other.nameZh)).toBeTruthy()
})

test('Expo atlas · dragging the handle opens the list, changing sort and language keeps the selected home', async () => {
  const { homes } = await start()
  const selected = homes.over[0]!
  send({ action: 'select', id: selected.id })
  const handle = await button(t('more'))
  fireEvent.mouseDown(handle, { clientX: 195, clientY: 460, buttons: 1 })
  fireEvent.mouseMove(handle, { clientX: 195, clientY: 430, buttons: 1 })
  // PanResponder ignores two move events with the same timestamp.
  await new Promise((resolve) => setTimeout(resolve, 10))
  fireEvent.mouseMove(handle, { clientX: 195, clientY: 370, buttons: 1 })
  fireEvent.mouseUp(handle, { clientX: 195, clientY: 350 })
  await click(t('sort'))
  await click(t('cheapest'))
  await click('地图')
  await button(selected.title)
  await click(t('home'))
  await click(t('lang'))
  await click('English')
  await click('Find homes on a map')
  await button(selected.title)
  await button('Monthly ≤ ¥80k')
  await button('View costs')
  await click('Explore')
  await click('Language')
  await click('日本語')
  await click('地図で探す')
  await button(selected.title)
  await button('月額 ≤ 8 万')
  await button('費用の内訳')
})

test('Expo atlas · exact station names take precedence over campus aliases and clear campus time', async () => {
  const { school } = await start()
  const stations = await api.all<{ nameZh: string }>('/stations')
  const station = stations.find((s) => school.aliases.includes(s.nameZh) && s.nameZh !== '早稻田')!
  await click(t('searchHint'))
  fireEvent.change(await screen.findByLabelText(t('searchHint'), { selector: 'input' }), {
    target: { value: station.nameZh },
  })
  await click('按关键词查找 · ' + station.nameZh)
  await button('通学 · 不限')
  expect(screen.getByText(station.nameZh)).toBeTruthy()
  expect(screen.queryByText(/坐车|走路 \d+ 分/)).toBeNull()
})

test('Expo Web · a message from the wrong origin or frame cannot change the selected home', async () => {
  const { homes } = await start()
  const frame = screen.getByTitle(t('map')) as HTMLIFrameElement
  const lead = homes.fit[0]!,
    next = homes.over[0]!
  const data = JSON.stringify({ action: 'select', id: next.id })
  fireEvent(
    window,
    new MessageEvent('message', { data, origin: 'https://invalid.example', source: frame.contentWindow }),
  )
  fireEvent(
    window,
    new MessageEvent('message', { data, origin: new URL(frame.src).origin, source: window }),
  )
  send({ action: 'select', id: 'not-a-home' })
  expect(await button(lead.title)).toBeTruthy()
  expect(screen.queryByRole('button', { name: next.title })).toBeNull()
  send({ action: 'select', id: next.id })
  expect(await button(next.title)).toBeTruthy()
})

test('Expo atlas · a sentence becomes removable conditions, a hidden home can be brought back', async () => {
  const { homes } = await start()
  await click(t('searchHint'))
  fireEvent.change(await screen.findByLabelText(t('searchHint'), { selector: 'input' }), {
    target: { value: '早稻田附近，月付9万内，免礼金' },
  })
  await click('按这些条件找')
  await button('月支出 ≤ 9 万')
  await click('去掉：' + t('noKeyMoney'))
  await waitFor(() => expect(screen.queryByRole('button', { name: '去掉：' + t('noKeyMoney') })).toBeNull())
  const title = homes.fit[0]!.title
  await click(t('list'))
  await click('不要这套 · ' + title)
  await waitFor(() => expect(screen.queryByRole('button', { name: '不要这套 · ' + title })).toBeNull())
  await click('撤回')
  await button('不要这套 · ' + title)
})

test('Expo looks · one tap changes the whole app and its map, and the choice survives a restart', async () => {
  await start()
  const wall = () => getComputedStyle(screen.getAllByRole('tab')[0]!.parentElement!).backgroundColor
  const walls = new Set([wall()])
  await click(t('home'))
  const fronts = {
    晴间志: '住进有光的地方',
    晴窗东京: /在东京，\s*租一扇晴天/,
    通学线: /^从.*早稻田大学.*出发/,
    几点有太阳: /找一间，\s*有太阳的房/,
  }
  for (const [name, title] of Object.entries(fronts)) {
    await click('换外观')
    await click(name)
    await click(t('close'))
    await screen.findByRole('heading', { name: title })
    walls.add(wall())
  }
  expect(walls.size).toBe(4)
  await click('换外观')
  await click('通学线')
  await click(t('close'))
  expect(JSON.parse(localStorage.getItem('iesora.device.v1')!).look).toBe('d')
  await click('地图找房')
  const heard = vi.spyOn(
    ((await screen.findByTitle(t('map'))) as HTMLIFrameElement).contentWindow!,
    'postMessage',
  )
  send({ action: 'ready' })
  await waitFor(() => expect(JSON.parse(String(heard.mock.calls.at(-1)?.[0])).look).toBe('d'))
  cleanup()
  const { default: App } = await import('../../mobile/App')
  history.replaceState(null, '', '/')
  render(<App />)
  await screen.findByText('为你推荐')
  fireEvent.click(await screen.findByRole('tab', { name: '我的' }))
  await click(t('news'))
  await screen.findByRole('heading', { name: fronts.通学线 })
})
