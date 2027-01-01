// @vitest-environment-options {"url":"http://127.0.0.1:5173/"}
import { expect, vi, test, afterEach, beforeEach } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within, configure } from '@testing-library/react'
import {
  featureText,
  applicationStage,
  createApi,
  translator,
  jstDate,
  yen,
  type Viewing,
  type Inquiry,
} from '@iesora/shared'
import { App as Web } from '../src/App'

// Keep UI state, HTTP and PostgreSQL real. Replace only the map and device peripherals.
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
vi.mock('../src/PropertyMap', () => ({ default: () => null }))
vi.mock('../../mobile/src/MapView', () => ({ MapView: () => null }))
configure({ asyncUtilTimeout: 5000 })
const t = translator('zh')
const base = import.meta.env.VITE_API_URL
const publicApi = createApi(base)
const button = (name: string) => screen.findByRole('button', { name })
const click = async (name: string) => fireEvent.click(await button(name))
const type = async (name: string, value: string) =>
  fireEvent.change(await screen.findByLabelText(name), { target: { value } })
const nav = async (href: string) => {
  const link = await waitFor(() => {
    const a = document.querySelector<HTMLAnchorElement>('a[href="' + href + '"]')
    expect(a).not.toBeNull()
    return a!
  })
  fireEvent.click(link)
}
const showWeb = (path: string) => {
  history.replaceState(null, '', path)
  render(<Web />)
}
beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  window.scrollTo = vi.fn()
  vi.stubGlobal('__DEV__', true)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
test('7 · direct fee page contains no form or submit action, every amount agrees with API', async () => {
  const p = (await publicApi.properties())[0]!
  const fees = await publicApi.costs(p.id)
  showWeb('/rent/' + p.id + '/costs')
  await screen.findByText(t('readOnly'))
  await screen.findByText(yen(fees.total))
  const main = document.querySelector('main')!
  expect(main.querySelector('form,button,input[type="submit"],a[href$="/apply"]')).toBeNull()
  const values = [...main.querySelectorAll('.costs .kv:not(.total) dd')].map((el) =>
    Number(el.textContent?.match(/¥([\d,]+)/)?.[1]?.replaceAll(',', '') || 0),
  )
  expect(values).toHaveLength(fees.items.length)
  expect(values.reduce((a, b) => a + b, 0)).toBe(fees.total)
  expect(p.initialTotal).toBe(fees.total)
  expect(p.unconfirmedCount).toBe(fees.unconfirmed.length)
  expect(main.querySelector('.total dd')?.textContent).toBe(yen(fees.total))
})
test('public browsing → login → optional nationality → return to listing → favorite → no staff UI', async () => {
  const p = (await publicApi.properties())[0]!
  const url = '/rent/' + p.id
  showWeb(url)
  await click(t('inquire'))
  await type(t('identifier'), 'new-journey@example.test')
  await click(t('getCode'))
  await click(t('signIn'))
  await type(t('nickname'), '林间')
  const nationality = document.querySelector<HTMLInputElement>('input[name=nationality]')!
  expect(nationality.value).toBe('')
  await click(t('save'))
  await button(t('inquire'))
  expect(location.pathname).toBe(url)
  expect(document.querySelector('a[href^="/admin"],a[href^="/partner"]')).toBeNull()
  const favorite = (await screen.findAllByRole('button', { name: new RegExp(t('favorite')) }))[0]!
  fireEvent.click(favorite)
  await waitFor(async () =>
    expect(
      (await createApi(base, sessionStorage.getItem('iesora.v1.access')).favorites()).map((x) => x.id),
    ).toContain(p.id),
  )
})
test('Expo WeChat viewing → Web partner marks deal → Expo tenant confirms the price in My inquiries', async () => {
  const { default: Mobile } = await import('../../mobile/App')
  const p = (await publicApi.properties())[0]!
  render(<Mobile />)
  await click(p.title)
  await click(t('inquire'))
  await click(t('tenant'))
  await screen.findByLabelText(t('code'))
  fireEvent.click((await screen.findAllByRole('button', { name: t('signIn') })).at(-1)!)
  await waitFor(() => expect(sessionStorage.getItem('iesora.v1.mobile')).toBeTruthy())
  await waitFor(() => expect(screen.queryByLabelText(t('code'))).toBeNull())
  expect(await button('分享房源')).toBeTruthy()
  await click(t('inquire'))
  const message = '双端联调 · 请问周末可以线上看房吗？'
  await type(t('messages'), message)
  await click(t('send'))
  await screen.findByText(t('safety'))
  await screen.findByText(message)
  const studentToken = sessionStorage.getItem('iesora.v1.mobile')!
  const student = createApi(base, studentToken)
  // Book in the conversation so the same inquiry and appointments stay linked.
  await click(t('reserve'))
  await click(t('wechat'))
  await type(t('wechat'), 'cross_wechat')
  const day = jstDate(new Date(Date.now() + 3 * 86400000))
  if (!screen.queryByRole('button', { name: day })) await click('下个月')
  await click(day)
  await click('14:00')
  await click(t('book'))
  await screen.findByText(t('booked'))
  const v = (await student.all<Viewing>('/me/viewings')).find((row) => row.contactValue === 'cross_wechat')!
  expect(v.status).toBe('requested')
  expect(JSON.stringify(v)).toContain(new Date(day + 'T14:00:00+09:00').toISOString())
  cleanup()
  sessionStorage.clear()
  showWeb('/login')
  await click(t('agent') + ' 1')
  await click(t('signIn'))
  await nav('/partner/inquiries')
  await screen.findByText(message)
  await nav('/partner/viewings')
  const target = await screen.findByText(/cross_wechat/)
  fireEvent.click(within(target.closest('article')!).getByRole('button', { name: t('confirm') }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.click(within(dialog).getByRole('button', { name: t('confirm') }))
  await waitFor(async () => {
    const bookings = await student.all<Viewing>('/me/viewings')
    expect(bookings.find((x) => x.id === v.id)?.status).toBe('confirmed')
  })
  const q = (await student.all<{ id: string; status: string }>('/me/inquiries')).find(
    (x) => x.id === v.inquiryId,
  )
  expect(q?.status).toBe('viewing')
  await nav('/partner/inquiries')
  const row = within((await screen.findByText(message)).closest('article')!)
  fireEvent.click(row.getByRole('button', { name: t('markSigned') }))
  const mark = within(await screen.findByRole('dialog'))
  await mark.findByText(t('markNote'))
  fireEvent.click(mark.getByRole('button', { name: t('confirm') }))
  await screen.findByText(t('awaitingTenant'))
  const inquiry = async () =>
    (await student.all<Inquiry>('/me/inquiries')).find((i) => i.id === v.inquiryId)!
  expect((await inquiry()).status).toBe('viewing')
  expect((await inquiry()).awaitingTenant).toBe(true)
  cleanup()
  sessionStorage.clear()
  localStorage.clear()
  sessionStorage.setItem('iesora.v1.mobile', studentToken)
  render(<Mobile />)
  // The session is still being read. The previous action must not be exposed as sign-in.
  expect(screen.queryByRole('button', { name: t('signIn') })).toBeNull()
  await button('小晴')
  fireEvent.click(await screen.findByRole('tab', { name: t('me') }))
  expect((await screen.findByRole('tab', { name: t('me') })).getAttribute('aria-selected')).toBe('true')
  await click(t('inquiries'))
  await click(t('confirmDeal'))
  await screen.findByText(t('confirmCopy'))
  expect((await inquiry()).signedAt).toBeNull()
  await click(t('yesDeal'))
  await waitFor(async () => expect((await inquiry()).status).toBe('signed'))
  expect((await inquiry()).signedRent).toBe(p.rent)
  await waitFor(() => expect(screen.queryByRole('button', { name: t('confirmDeal') })).toBeNull())
}, 35000)
test('Web partner changes a live title, moderator uses TOTP and reviews before it becomes public', async () => {
  showWeb('/login?returnTo=/partner/properties')
  await click(t('agent') + ' 2')
  await click(t('signIn'))
  const edit = await screen.findAllByRole('link', { name: t('change') })
  const original = edit[0]!.getAttribute('href')!.split('/')[3]
  fireEvent.click(edit[0]!)
  const title = '木漏日公寓 · 审核测试'
  await type(t('listTitle'), title)
  await click(t('save'))
  const entry = await screen.findByText(new RegExp(title))
  expect(within(entry.closest('article')!).getByText(t('in_review'))).toBeTruthy()
  expect((await publicApi.properties()).some((x) => x.id === original)).toBe(false)
  cleanup()
  sessionStorage.clear()
  localStorage.clear()
  showWeb('/login?returnTo=/admin/properties')
  await click(t('admin'))
  const otp = await screen.findByLabelText(new RegExp(t('mfa')))
  fireEvent.change(otp, { target: { value: process.env.IESORA_TEST_OTP } })
  await click(t('signIn'))
  const queued = await screen.findByText(new RegExp(title))
  fireEvent.click(within(queued.closest('article')!).getByRole('button', { name: t('accept') }))
  const form = within(await screen.findByRole('dialog'))
  fireEvent.change(form.getByLabelText(t('reason')), { target: { value: '已核对资料' } })
  fireEvent.click(form.getByRole('button', { name: t('confirm') }))
  await waitFor(async () => {
    const listing = (await publicApi.properties()).find((x) => x.id === original)
    expect(listing?.title).toBe(title)
    expect(listing?.addressFull).toBeUndefined()
  })
})
test('school search and rental filter URLs survive a reload; P2 routes remain hidden', async () => {
  showWeb('/schools?q=' + encodeURIComponent('わせだ'))
  const result = await screen.findByText('早稻田大学')
  fireEvent.click(result.closest('a')!)
  await waitFor(() => expect(location.pathname).toMatch(/^\/schools\/[a-f\d-]+$/))
  await click('更多筛选')
  const filters = within(await screen.findByRole('dialog'))
  fireEvent.click(filters.getByLabelText(t('studentOk')))
  fireEvent.click(filters.getByRole('button', { name: /^看 \d+ 套$/ }))
  await waitFor(() => expect(location.search).toContain('tags=studentOk'))
  const url = location.pathname + location.search
  cleanup()
  showWeb(url)
  expect(await button('去掉：' + t('studentOk'))).toBeTruthy()
  expect(document.querySelector('a[href="/stays"],a[href="/community"],a[href="/wallet"]')).toBeNull()
  cleanup()
  showWeb('/me/stays')
  await screen.findByText('404')
  expect(location.pathname).toBe('/me/stays')
})

test('Web follow-up reloads changed terms and waits for an explicit confirmation at the new price', async () => {
  const session = async (email: string) => {
    const { previewCode } = await publicApi.post<{ previewCode: string }>('/auth/codes', {
      channel: 'email',
      destination: email,
    })
    return (await publicApi.login(email, previewCode, 'zh')).accessToken
  }
  const token = await session('pricing-tenant@example.test')
  const tenant = createApi(base, token)
  const agent = (await getSession('agent3')).api
  const property = (await agent.all<{ id: string; rent: number }>('/partner/properties'))[0]!
  const { inquiry } = await tenant.inquire(property.id)
  const path = '/partner/inquiries/' + inquiry.id
  sessionStorage.setItem('iesora.v1.access', token)
  showWeb('/me/inquiries')
  const openFeedback = async () => {
    await click(t('feedback'))
    const dialog = within(await screen.findByRole('dialog'))
    fireEvent.change(dialog.getByRole('combobox'), { target: { value: 'signed' } })
    return dialog
  }
  const oldPage = await openFeedback()
  await oldPage.findByText(t('followupNote'))
  const amount = property.rent + 3200
  await agent.post(path + '/mark-signed', { signedAt: new Date().toISOString(), monthlyRent: amount })
  fireEvent.click(oldPage.getByRole('button', { name: t('sendFeedback') }))
  await screen.findByText(t('inquiryUpdated'))
  await screen.findByText(t('awaitingTenant'))
  expect((await agent.get<Inquiry>(path)).signedAt).toBeNull()
  const refreshed = await openFeedback()
  expect(refreshed.getByText(t('dealRent') + ' · ' + yen(amount))).toBeTruthy()
  await refreshed.findByText(t('confirmCopy'))
  fireEvent.click(refreshed.getByRole('button', { name: t('sendDealFeedback') }))
  await waitFor(async () => expect((await agent.get<Inquiry>(path)).signedRent).toBe(amount))
  await waitFor(() => expect(screen.queryByRole('button', { name: t('feedback') })).toBeNull())
}, 20000)

// 3.0 exercises both clients with real HTTP, WebSocket and isolated PostgreSQL.
// The development adapter supplies codes in-process. No third-party account is contacted.
const fixtures = new Map<string, string>()
async function getSession(alias: string) {
  const token = fixtures.get(alias)
  if (token) return { token, api: createApi(base, token) }
  const email = alias + '@example.test'
  const code = await publicApi.post<{ previewCode: string }>('/auth/codes', {
    channel: 'email',
    destination: email,
  })
  const auth = await publicApi.login(email, code.previewCode, 'zh')
  fixtures.set(alias, auth.accessToken)
  return { token: auth.accessToken, api: createApi(base, auth.accessToken) }
}
function showAs(token: string, path: string) {
  cleanup()
  sessionStorage.clear()
  sessionStorage.setItem('iesora.v1.access', token)
  showWeb(path)
}
test('3.0 · agency quote → actual two-step web submission → agency accepts, requests documents → student supplies → one candidate enters signing', async () => {
  const [student, agent] = await Promise.all([getSession('he'), getSession('agent3')])
  const rows = await agent.api.all<import('@iesora/shared').Property>(
    '/partner/properties?status=published',
  )
  const p = rows.find((v) => v.status === 'published')!
  const q = await student.api.inquire(p.id, 'V3 · 请确认入住费用')
  const path = '/messages/' + q.threadId
  showAs(agent.token, path)
  await screen.findAllByText('V3 · 请确认入住费用')
  await click('发送报价')
  const form = await screen.findByRole('dialog')
  const start = jstDate(new Date(Date.now() + 86400000 * 15))
  const fill = (element: Element, value: string) => fireEvent.change(element, { target: { value } })
  fill(form.querySelector('input[name=startDate]')!, start)
  const monthly = p.rent + 1300
  for (const item of form.querySelectorAll<HTMLInputElement>('input[type=number]'))
    if (!item.value) fill(item, '0')
  fill(form.querySelector('input[name=firstRent]')!, String(monthly))
  fill(form.querySelector('textarea[name=note]')!, 'V3 · 已与房东核对')
  fireEvent.click(within(form).getByRole('button', { name: /发送/ }))
  await screen.findByText('V3 · 已与房东核对')
  showAs(student.token, path)
  await screen.findByText('V3 · 已与房东核对')
  await nav('/rent/' + p.id + '/apply')
  const apply = await screen.findByRole('heading', { name: t('leaseApply') })
  const root = apply.closest('main')!
  const skip = root.querySelector('[name=skipViewingReason]')
  if (skip) fill(skip, 'overseas')
  fill(root.querySelector('[name=desiredMoveInDate]')!, start)
  fill(root.querySelector('[name=message]')!, 'V3 · 独自入住')
  const mine = async () =>
    (await student.api.personalJourney()).applications.find((a) => a.propertyId === p.id)
  expect(await mine()).toBeUndefined()
  expect(screen.queryByRole('button', { name: t('submitApplication') })).toBeNull()
  await click('核对费用和资料')
  expect(await mine()).toBeUndefined()
  expect((await button(t('submitApplication'))).hasAttribute('disabled')).toBe(true)
  expect(root.textContent).toContain(yen(monthly + p.mgmtFee))
  await click(t('change'))
  expect(root.querySelector<HTMLTextAreaElement>('textarea')!.value).toBe('V3 · 独自入住')
  await click('核对费用和资料')
  fireEvent.click(await screen.findByRole('checkbox'))
  await click(t('submitApplication'))
  await screen.findByText('待中介受理')
  const app = (await mine())!
  expect(app.feeSnapshot?.rent).toBe(monthly)
  expect(app.status).toBe('pending')
  expect(app.contract).toBeNull()
  showAs(agent.token, '/partner/applications')
  await click('受理申请')
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: t('confirm') }))
  await screen.findByText('审核中')
  await click('要求补件')
  const request = within(await screen.findByRole('dialog'))
  fill(request.getByRole('textbox'), 'V3 · 请补充在读信息')
  fireEvent.click(request.getByRole('button', { name: t('confirm') }))
  await screen.findByText('待补充资料')
  showAs(student.token, '/me/leases/' + app.id)
  await screen.findByText('V3 · 请补充在读信息')
  await click('补充资料')
  const answer = within(await screen.findByRole('dialog'))
  fill(answer.getByRole('textbox'), 'V3 · 研究生一年级')
  fireEvent.click(answer.getByRole('button', { name: t('confirm') }))
  await screen.findByText('审核中')
  showAs(agent.token, path)
  await nav('/partner/applications/' + app.id)
  await screen.findByText(/研究生一年级/)
  await click('进入待签约')
  const decide = within(await screen.findByRole('dialog'))
  expect((await mine())?.status).toBe('reviewing')
  expect(decide.getByText(/其他申请会自动结束/)).toBeTruthy()
  fireEvent.click(decide.getByRole('button', { name: t('confirm') }))
  await waitFor(async () => expect((await mine())?.status).toBe('approved'))
  expect((await mine())?.contract?.status).toBe('draft')
  const inquiry = (await student.api.personalJourney()).inquiries.find((i) => i.id === q.inquiry.id)
  expect(inquiry?.signedAt).toBeNull()
}, 30000)
test('3.0 · favorite in Expo → saved-only pins and focus → same home on web → unsave', async () => {
  const { default: Mobile } = await import('../../mobile/App')
  const student = await getSession('lin')
  sessionStorage.setItem('iesora.v1.mobile', student.token)
  history.replaceState(null, '', '/')
  render(<Mobile />)
  await screen.findByText('为你推荐')
  const hearts = await screen.findAllByRole('button', { name: /^收藏 / })
  fireEvent.click(hearts[0]!)
  const current = await screen.findByRole('button', { name: /^取消收藏 / })
  expect(current).toBeTruthy()
  const saved = (await student.api.favorites())[0]!
  fireEvent.click(await screen.findByRole('tab', { name: '我的' }))
  await screen.findByText(saved.title)
  await click('全部')
  await click('定位 ' + saved.title)
  await screen.findByTitle(t('map'))
  const frame = screen.getByTitle(t('map')) as HTMLIFrameElement
  const heard = vi.spyOn(frame.contentWindow!, 'postMessage')
  fireEvent(
    window,
    new MessageEvent('message', {
      origin: new URL(frame.src).origin,
      source: frame.contentWindow,
      data: JSON.stringify({ action: 'ready', partial: true }),
    }),
  )
  await waitFor(() => expect(heard).toHaveBeenCalled())
  const state = JSON.parse(String(heard.mock.calls.at(-1)![0]))
  expect(state.selected).toBe(saved.id)
  expect(state.homes.find((h: { id: string }) => h.id === saved.id).saved).toBe(true)
  expect(state.camera.zoom).toBe(16)
  fireEvent(
    window,
    new MessageEvent('message', {
      origin: new URL(frame.src).origin,
      source: frame.contentWindow,
      data: JSON.stringify({ action: 'mode', mode: 'initial' }),
    }),
  )
  await waitFor(() =>
    expect(JSON.parse(String(heard.mock.calls.at(-1)![0]))).toMatchObject({
      type: 'iesora.map/change/1',
      mode: 'initial',
      revision: state.revision,
    }),
  )
  expect(JSON.parse(String(heard.mock.calls.at(-1)![0]))).not.toHaveProperty('homes')
  expect(JSON.stringify(state)).not.toContain(student.token)
  await click(t('back'))
  await click('全部显示在地图')
  await screen.findByText(saved.title)
  const frame2 = screen.getByTitle(t('map')) as HTMLIFrameElement
  const received = vi.spyOn(frame2.contentWindow!, 'postMessage')
  fireEvent(
    window,
    new MessageEvent('message', {
      origin: new URL(frame2.src).origin,
      source: frame2.contentWindow,
      data: JSON.stringify({ action: 'ready' }),
    }),
  )
  await waitFor(() => expect(received).toHaveBeenCalled())
  const savedMap = JSON.parse(String(received.mock.calls.at(-1)![0]))
  expect(savedMap.keepAll).toBe(true)
  expect(savedMap.homes.map((x: { id: string }) => x.id)).toEqual([saved.id])
  showAs(student.token, '/me/favorites')
  await screen.findByText(saved.title)
  await click('取消收藏')
  await waitFor(async () => expect(await student.api.favorites()).toHaveLength(0))
}, 25000)

test('3.0 · Expo costs are read only, the form survives edits and only an agreed final review submits', async () => {
  const { default: Mobile } = await import('../../mobile/App')
  const student = await getSession('expo-tenant')
  await student.api.saveProfile({ nickname: '小风' })
  const agent = await getSession('agent3')
  const reserved = (await agent.api.all<import('@iesora/shared').Application>('/partner/applications'))
    .filter((v) => v.status === 'approved')
    .map((v) => v.propertyId)
  sessionStorage.setItem('iesora.v1.mobile', student.token)
  history.replaceState(null, '', '/')
  render(<Mobile />)
  await screen.findByText('为你推荐')
  const listed = (await publicApi.properties()).filter(
    (x) => !!screen.queryByRole('button', { name: x.title }),
  )
  const p = listed.find((x) => !reserved.includes(x.id))!
  expect(p).toBeDefined()
  await click(p.title)
  await click(t('viewCosts'))
  expect(screen.queryByRole('button', { name: t('submitApplication') })).toBeNull()
  const dismiss = async () => {
    const close = screen.getAllByRole('button', { name: t('close') }).at(-1)!
    fireEvent.click(close)
    await waitFor(() => expect(close.isConnected).toBe(false))
  }
  await dismiss()
  await click('分享房源')
  await screen.findByText(new RegExp('/rent/' + p.id + '$'))
  await dismiss()
  await click(t('leaseApply'))
  const mine = async () =>
    (await student.api.personalJourney()).applications.find((x) => x.propertyId === p.id)
  const date = jstDate(new Date(Date.now() + 86400000 * 28))
  await click(featureText('abroad', 'zh'))
  await type(t('moveIn'), date)
  await type(t('occupants'), '2')
  await type(t('note'), 'V3 · 手机申请')
  expect(await mine()).toBeUndefined()
  expect(screen.queryByRole('button', { name: t('submitApplication') })).toBeNull()
  await click('核对费用和资料')
  const confirm = await button(t('submitApplication'))
  expect(confirm.getAttribute('aria-disabled') === 'true' || confirm.hasAttribute('disabled')).toBeTruthy()
  fireEvent.click(confirm)
  expect(await mine()).toBeUndefined()
  await click(t('change'))
  expect(((await screen.findByLabelText(t('moveIn'))) as HTMLInputElement).value).toEqual(date)
  await click('核对费用和资料')
  const consent = await screen.findByLabelText(t('consent'))
  fireEvent.click(consent)
  expect((consent as HTMLInputElement).checked).toBeTruthy()
  expect((await button(t('submitApplication'))).hasAttribute('disabled')).toBe(false)
  await click(t('submitApplication'))
  await waitFor(async () => expect((await mine())?.status).toBe('pending'), { timeout: 2500 })
  expect((await mine())?.occupants).toEqual(2)
  expect((await mine())?.message).toBe('V3 · 手机申请')
  await screen.findByText(new RegExp(applicationStage('pending', 'zh') + '$'))
}, 30000)
test('3.0 · two active clients exchange messages, keep an unsent draft private and clear unread status', async () => {
  const { default: Mobile } = await import('../../mobile/App')
  const [student, agency] = await Promise.all([getSession('lin'), getSession('agent3')])
  const p = (
    await agency.api.all<import('@iesora/shared').Property>('/partner/properties?status=published')
  ).at(-1)!
  const connected = new Set<WebSocket>(),
    notified = new Set<WebSocket>()
  // Observe the real local sockets. A pass through the slower polling fallback is not enough here.
  class ObservedSocket extends WebSocket {
    constructor(url: string) {
      super(url)
      this.addEventListener('message', ({ data }) => {
        const msg = JSON.parse(String(data))
        if (msg.type === 'ready') connected.add(this)
        if (msg.type === 'message' && msg.threadId === threadId) notified.add(this)
      })
      this.addEventListener('close', () => connected.delete(this))
    }
  }
  vi.stubGlobal('WebSocket', ObservedSocket)
  const mark = 'V3 · 我在海外，能先看视频吗？',
    draft = '这条还没发 · 仅自己可见'
  const { threadId } = await student.api.inquire(p.id, mark)
  const timeline = async () => student.api.messages(threadId)
  const unread = async (api: typeof student.api) =>
    (await api.all<import('@iesora/shared').Thread>('/threads')).find((x) => x.id === threadId)?.unreadCount
  expect(await unread(agency.api)).toBeGreaterThan(0)
  sessionStorage.setItem('iesora.v1.mobile', student.token)
  history.replaceState(null, '', '/')
  const phone = within(render(<Mobile />).container)
  await phone.findByText('为你推荐')
  fireEvent.click(await phone.findByRole('tab', { name: /消息/ }))
  fireEvent.click(await phone.findByText(mark))
  const compose = (ui: typeof phone) => ui.findByRole('textbox', { name: t('messages') })
  fireEvent.change(await compose(phone), { target: { value: draft } })
  fireEvent.click(await phone.findByRole('button', { name: t('back') }))
  const pending = await phone.findByText('草稿 · ' + draft)
  expect((await timeline()).some((m) => m.body === draft)).toBe(false)
  fireEvent.click(pending)
  expect(((await compose(phone)) as HTMLTextAreaElement).value).toBe(draft)
  sessionStorage.setItem('iesora.v1.access', agency.token)
  history.replaceState(null, '', '/messages/' + threadId)
  const other = within(render(<Web />).container)
  await other.findByText(mark)
  expect(other.queryByText(draft)).toBeNull()
  await waitFor(async () => expect(await unread(agency.api)).toBe(0))
  await waitFor(() => expect(connected.size).toBeGreaterThanOrEqual(2))
  notified.clear()
  const reply = 'V3 · 可以，周六下午三点方便吗？'
  fireEvent.change(await compose(other), { target: { value: reply } })
  fireEvent.click(await other.findByRole('button', { name: t('send') }))
  await phone.findByText(reply, {}, { timeout: 11000 })
  expect(((await compose(phone)) as HTMLTextAreaElement).value).toBe(draft)
  const response = 'V3 · 可以，这就预约'
  fireEvent.change(await compose(phone), { target: { value: response } })
  fireEvent.click(await phone.findByRole('button', { name: t('send') }))
  await other.findByText(response, {}, { timeout: 11000 })
  await waitFor(async () => {
    expect(await unread(agency.api)).toBe(0)
    expect(await unread(student.api)).toBe(0)
    expect(notified.size).toBeGreaterThanOrEqual(2)
    const live = await timeline()
    expect(live.slice(-3).map((m) => m.body)).toEqual([mark, reply, response])
    expect(live.slice(-3).every((m) => m.readAt)).toBe(true)
    expect(live.filter((m) => m.body === response)).toHaveLength(1)
  })
  expect(((await compose(phone)) as HTMLTextAreaElement).value).toBe('')
}, 35000)

test('3.0 · Expo map applies one temporary criterion and restores camera, selection and cost mode', async () => {
  const { default: Mobile } = await import('../../mobile/App')
  history.replaceState(null, '', '/?tab=map')
  render(<Mobile />)
  const frame = (await screen.findByTitle(t('map'))) as HTMLIFrameElement
  const sent = vi.spyOn(frame.contentWindow!, 'postMessage')
  const send = (data: unknown) =>
    fireEvent(
      window,
      new MessageEvent('message', {
        origin: new URL(frame.src).origin,
        source: frame.contentWindow,
        data: JSON.stringify(data),
      }),
    )
  const state = () => JSON.parse(String(sent.mock.calls.at(-1)![0]))
  send({ action: 'ready', partial: true })
  await waitFor(() => expect(sent).toHaveBeenCalled())
  const initial = state()
  expect(initial.homes.length).toBeGreaterThan(1)
  const camera = { lat: 35.692, lng: 139.781, zoom: 14 }
  send({ action: 'custom', camera })
  await click('免礼金')
  fireEvent.click(await screen.findByRole('button', { name: /^只看符合的房源/ }))
  await waitFor(() => expect(state().spotlight).toBe('免礼金'))
  const active = state()
  expect(active.homes.length).toBeLessThan(initial.homes.length)
  expect(active.homes.length).toBeGreaterThan(0)
  expect(active.revision).toBeGreaterThan(initial.revision)
  expect(JSON.parse(localStorage.getItem('iesora.device.v1')!).spotlight).toEqual({ tags: ['noKeyMoney'] })
  expect(JSON.parse(localStorage.getItem('iesora.device.v1')!).discovery).toBeUndefined()
  send({ action: 'mode', mode: 'initial' })
  await waitFor(() => expect(state().mode).toBe('initial'))
  expect(state().spotlight).toBeUndefined()
  expect(state().camera).toEqual(camera)
  expect(state().selected).toBe(initial.selected)
  expect(state().homes.map((h: { id: string }) => h.id)).toEqual(
    initial.homes.map((h: { id: string }) => h.id),
  )
  await click('筛选')
  await click('户型与楼栋')
  const layout = await screen.findByRole('button', { name: '1K' })
  fireEvent.click(layout)
  fireEvent.click(await screen.findByRole('button', { name: /^应用条件/ }))
  await waitFor(() =>
    expect(JSON.parse(localStorage.getItem('iesora.device.v1')!).discovery.layouts).toEqual(['1K']),
  )
  await waitFor(() => expect(state().homes.length).toBeLessThan(initial.homes.length))
  expect(state().spotlight).toBeUndefined()
}, 25000)
