import { TOTP } from 'otpauth'
import { adapters } from '../src/services.js'
import { db } from '../src/db.js'
import { config, production } from '../src/config.js'
export function development() {
  if (production || process.env.DEMO_AUTH !== 'true') return
  if (!['127.0.0.1', 'localhost', '::1'].includes(config.HOST))
    throw Error('Local authentication requires a loopback address')
  adapters.sendCode = async (_channel, _destination, code) => ({ previewCode: code })
  const google = adapters.google
  adapters.google = async (idToken) =>
    idToken === 'local-browser'
      ? { sub: 'local-google-identity', email: 'google@example.test' }
      : google(idToken)
  adapters.extract = async (data) =>
    data.type === 'image'
      ? { title: '图纸示例 · 朝露馆', rent: 73000, mgmtFee: 3000, sizeSqm: 24.3, layout: '1K' }
      : null
}
export async function currentOtp() {
  const admin = await db.user.findUniqueOrThrow({ where: { email: 'admin@example.test' } })
  if (production || process.env.DEMO_AUTH !== 'true' || !admin.totpSecret)
    throw Error('Local development only')
  return new TOTP({ secret: admin.totpSecret }).generate()
}
