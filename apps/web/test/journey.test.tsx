import { expect, vi, test, afterEach, beforeEach } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within, configure } from '@testing-library/react'
import { createApi, translator, jstDate, yen, type Viewing, type Inquiry } from '@iesora/shared'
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
  await button('小晴')
  await click(t('inquire'))
  const message = '双端联调 · 请问周末可以线上看房吗？'
  await type(t('question'), message)
  await click(t('send'))
  await screen.findByText(t('safety'))
  await screen.findByText(message)
  const studentToken = sessionStorage.getItem('iesora.v1.mobile')!
  const student = createApi(base, studentToken)
  fireEvent.click(await screen.findByRole('tab', { name: t('home') }))
  await click(p.title)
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
  await click('小晴')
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
  const agent = createApi(base, await session('agent3@example.test'))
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
