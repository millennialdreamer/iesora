import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import { noticeLabel, noticePath, noticeText, type Lang } from '@iesora/shared'
import { config } from './config.js'
import { db } from './db.js'

/** Email leaves through Resend and LINE through the Messaging API. Each switches on once its keys are set. */
export const mailReady = () => !!(config.RESEND_API_KEY && config.MAIL_FROM)
export const lineReady = () =>
  !!(config.LINE_CHANNEL_TOKEN && config.LINE_CHANNEL_SECRET && config.LINE_ADD_URL)

async function post(url: string, token: string, body: unknown, key?: string) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      ...(key ? { 'Idempotency-Key': key } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  })
  // The status is enough to find the cause. Addresses and message text stay out of the logs.
  if (!res.ok) throw Error('delivery ' + new URL(url).host + ' ' + res.status)
}
export const sendMail = (to: string, subject: string, text: string) =>
  post('https://api.resend.com/emails', config.RESEND_API_KEY!, {
    from: config.MAIL_FROM,
    to: [to],
    subject: subject.replace(/\s+/g, ' ').slice(0, 120),
    text,
  })
const lineText = (text: string) => [{ type: 'text', text: text.slice(0, 1500) }]
export const sendLine = (to: string, text: string) =>
  post('https://api.line.me/v2/bot/message/push', config.LINE_CHANNEL_TOKEN!, {
    to,
    messages: lineText(text),
  })
export const replyLine = (replyToken: string, text: string) =>
  post('https://api.line.me/v2/bot/message/reply', config.LINE_CHANNEL_TOKEN!, {
    replyToken,
    messages: lineText(text),
  })

const webUrl = () => (config.WEB_URL || config.origins[0]!).replace(/\/+$/, '')
export async function deliver(userId: string, type: string, channel = 'app', params: unknown = {}) {
  if (channel !== 'email' && channel !== 'line') return
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { email: true, lineUserId: true, locale: true },
  })
  if (!user) return
  const lang = (['zh', 'ja', 'en'].includes(user.locale) ? user.locale : 'zh') as Lang
  const values = Object.fromEntries(
    Object.entries((params ?? {}) as Record<string, unknown>).map(([k, v]) => [k, String(v ?? '')]),
  )
  const label = noticeLabel(type, lang)
  // Chats and contracts are only announced. Their content stays inside the site.
  const text = noticeText({ type, params: values }, lang) ?? label
  const link = webUrl() + (noticePath({ type, params: values }) ?? '/notifications')
  if (channel === 'email' && mailReady() && user.email)
    await sendMail(user.email, '住晴 · ' + label, text + '\n\n' + link)
  if (channel === 'line' && lineReady() && user.lineUserId)
    await sendLine(user.lineUserId, text + '\n' + link)
}

/** LINE signs the exact bytes it sends. */
export function signedByLine(raw: Buffer | undefined, signature: string | undefined) {
  if (!raw || !signature || !config.LINE_CHANNEL_SECRET) return false
  const expected = createHmac('sha256', config.LINE_CHANNEL_SECRET).update(raw).digest()
  const given = Buffer.from(signature, 'base64')
  return given.length === expected.length && timingSafeEqual(given, expected)
}
const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const lineCode = () => Array.from({ length: 8 }, () => letters[randomInt(letters.length)]).join('')
