import { OAuth2Client } from 'google-auth-library'
import { config } from './config.js'
import { fail, unavailable } from './core.js'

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
  push(userId: string, type: string): Promise<void>
  paymentPreview(amount: number): { enabled: false; charged: false; amount: number }
}
export const adapters: Gateways = {
  async sendCode() {
    unavailable()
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
  async push() {},
  paymentPreview(amount) {
    return { amount, enabled: false, charged: false }
  },
}
