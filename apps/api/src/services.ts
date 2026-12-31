import { OAuth2Client } from 'google-auth-library'
import type { Rate } from '@iesora/shared'
import { config } from './config.js'
import { fail, unavailable } from './core.js'
import { deliver, lineReady, mailReady, sendMail } from './outbound.js'

export type Identity = { sub: string; email?: string }
export interface Gateways {
  sendCode(
    channel: 'sms' | 'email',
    destination: string,
    code: string,
  ): Promise<void | Record<string, string>>
  google(idToken: string): Promise<Identity>
  translate(source: string, locale: string, preset?: string): Promise<string>
  extract(input: {
    type: 'text' | 'image'
    text?: string
    fileKeys?: string[]
  }): Promise<Record<string, unknown> | null>
  push(userId: string, type: string, channel?: string, params?: unknown): Promise<void>
  /** Delivery routes that really work on this server. The in-app inbox always does. */
  channels(): readonly string[]
  cnyRate(): Promise<Rate>
  paymentPreview(amount: number): { enabled: false; charged: false; amount: number }
}
export const adapters: Gateways = {
  async sendCode(channel, destination, code) {
    if (channel !== 'email' || !mailReady()) unavailable()
    await sendMail(
      destination,
      '住晴 ' + code,
      code + '\n\n验证码 5 分钟内有效 / 認証コード（5分間有効） / Valid for 5 minutes',
    )
  },
  async google(idToken) {
    if (!config.GOOGLE_CLIENT_ID) unavailable()
    const google = new OAuth2Client()
    const ticket = await google
      .verifyIdToken({ idToken, audience: config.GOOGLE_CLIENT_ID })
      .catch(() => fail(401, 'google', 'Google 身份无效'))
    const p = ticket.getPayload()
    if (!p?.sub || !p.email_verified) fail(401, 'google', '请使用已验证的 Google 身份')
    return { sub: p.sub, email: p.email?.toLowerCase() }
  },
  async translate(source, locale, preset) {
    return preset ?? '[' + locale + ' · stub] ' + source
  },
  async extract() {
    return null
  },
  push: deliver,
  channels: () => ['app', ...(mailReady() ? ['email'] : []), ...(lineReady() ? ['line'] : [])],
  async cnyRate() {
    const r = await fetch('https://api.frankfurter.dev/v1/latest?base=CNY&symbols=JPY', {
      signal: AbortSignal.timeout(4000),
    })
    const body = (await r.json()) as { date?: string; rates?: { JPY?: number } }
    const yen = body.rates?.JPY
    if (!r.ok || !body.date || !yen || yen < 5 || yen > 100) throw Error('rate')
    return { cny: 1 / yen, date: body.date }
  },
  paymentPreview(amount) {
    return { amount, enabled: false, charged: false }
  },
}
