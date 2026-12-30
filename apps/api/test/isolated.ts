import 'dotenv/config'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const url = new URL(process.env.DATABASE_URL!)
if (
  process.env.DEMO_AUTH !== 'true' ||
  process.env.NODE_ENV === 'production' ||
  !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
)
  throw Error('Local development database only')
const schema = 'v1test_' + randomUUID().replaceAll('-', '')
url.searchParams.set('schema', schema)
process.env.DATABASE_URL = url.href
const directory = mkdtempSync(path.join(tmpdir(), 'iesora-v1-test-'))
process.env.UPLOAD_DIR = directory
process.env.NODE_ENV = 'test'
const { db } = await import('../src/db.js')
export { db }
export function seed() {
  execFileSync(process.execPath, ['--import', 'tsx', 'prisma/seed.ts'], { stdio: 'pipe' })
}
export async function initialize() {
  execFileSync(
    process.execPath,
    [fileURLToPath(new URL('index.js', import.meta.resolve('prisma'))), 'migrate', 'deploy'],
    { stdio: 'pipe' },
  )
  const check = await db.$queryRaw<{ name: string }[]>`SELECT current_schema() AS name`
  if (check[0]?.name !== schema) throw Error('Test isolation failed')
  seed()
}
export async function dispose() {
  if (/^v1test_[0-9a-f]{32}$/.test(schema))
    await db.$executeRawUnsafe('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE')
  await db.$disconnect()
  rmSync(directory, { recursive: true, force: true })
}
