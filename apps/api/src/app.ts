import { openApi } from './openapi.js'
import { baseApp, errors, router } from './http.js'
import { db } from './db.js'
import { fail } from './core.js'
import './auth.js'
import './files.js'
import './properties.js'
import './discovery.js'
import './inquiries.js'
import './chat.js'
import './offers.js'
import './viewings.js'
import './management.js'
import './statements.js'
import './locale.js'
import './leases.js'
import './extras.js'
import './plans.js'
import './trust.js'
import './share.js'
export function createApp() {
  const app = baseApp()
  let spec: string | undefined
  app.get('/api/v1/openapi.json', (_req, res) => {
    spec ??= JSON.stringify(openApi())
    res.type('json').send(spec)
  })
  app.get('/api/v1/health', async (_req, res) => {
    await db.$queryRaw`SELECT 1`
    res.json({ ok: true })
  })
  app.use('/api/v1', router)
  app.use(() => fail(404, 'not_found', '接口不存在'))
  app.use(errors)
  return app
}
