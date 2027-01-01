import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { createServer } from 'node:net'

const root = fileURLToPath(new URL('../', import.meta.url))
const local = join(root, '.local')
const data = join(local, 'pgdata')
const env = join(root, 'apps/api/.env')
const passFile = join(local, 'pg-password')
const host = '127.0.0.1'
const port = process.env.IESORA_PG_PORT || '55439'
if (!/^\d{4,5}$/.test(port) || Number(port) < 1024 || Number(port) > 65535)
  throw Error('Invalid local port')
const cmd = process.argv[2]
// macOS PostgreSQL aborts with "postmaster became multithreaded" when no usable locale is set
const pgLocale = { ...process.env, LC_ALL: process.env.LC_ALL || 'C' }
const run = (program, args, options = {}) => {
  const result = spawnSync(program, args, { stdio: 'inherit', env: pgLocale, ...options })
  if (result.error)
    throw new Error(
      'Cannot run ' + program + '. Add the PostgreSQL bin directory to PATH. ' + result.error.message,
    )
  if (result.status !== 0) throw new Error(program + ' exited with status ' + result.status)
}
const running = () =>
  existsSync(join(data, 'PG_VERSION')) &&
  spawnSync('pg_ctl', ['-D', data, 'status'], { stdio: 'ignore' }).status === 0
const writePrivate = (file, text) => writeFileSync(file, text, { mode: 0o600, flag: 'wx' })
const secret = () => randomBytes(32).toString('hex')

if (cmd === 'down') {
  if (running()) run('pg_ctl', ['-D', data, '-w', 'stop', '-m', 'fast'])
  process.exit(0)
}
if (cmd !== 'up') throw Error('Expected up or down')
if (process.env.DATABASE_URL)
  throw Error(
    'DATABASE_URL already set. Use npm run prepare:db for your own database, or unset it before local setup.',
  )
if (
  existsSync(env) &&
  readFileSync(env, 'utf8').startsWith('# iesora-project-local\n') &&
  !readFileSync(env, 'utf8').includes('@' + host + ':' + port + '/iesora')
)
  throw Error('IESORA_PG_PORT differs from the existing local database. Use the same port.')
if (existsSync(env) && !readFileSync(env, 'utf8').startsWith('# iesora-project-local\n'))
  throw Error('Existing apps/api/.env preserved. Use npm run prepare:db for a custom database.')
if (!running()) {
  await new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(Number(port), host, () => probe.close(resolve))
  })
}
mkdirSync(local, { recursive: true, mode: 0o700 })
if (!existsSync(passFile)) {
  if (existsSync(join(data, 'PG_VERSION')))
    throw Error('Local PostgreSQL password missing. Existing data preserved.')
  writePrivate(passFile, secret() + '\n')
}
const pwd = readFileSync(passFile, 'utf8').trim()
if (!existsSync(join(data, 'PG_VERSION'))) {
  run('initdb', [
    '-D',
    data,
    '-U',
    'iesora',
    '--encoding=UTF8',
    '--locale=C',
    '--auth=scram-sha-256',
    '--pwfile=' + passFile,
  ])
}
if (!running())
  run('pg_ctl', [
    '-D',
    data,
    '-l',
    join(local, 'postgres.log'),
    '-o',
    '-h ' +
      host +
      ' -p ' +
      port +
      ' -c unix_socket_directories= -c shared_buffers=24MB -c max_connections=' +
      (Number(process.env.IESORA_PG_CONNECTIONS) || 30),
    '-w',
    'start',
  ])
const args = ['-h', host, '-p', port, '-U', 'iesora', '-d', 'postgres', '-X', '-v', 'ON_ERROR_STOP=1']
const pgEnv = { ...process.env, PGPASSWORD: pwd, PGCONNECT_TIMEOUT: '4' }
const check = spawnSync('psql', [...args, '-Atc', "SELECT 1 FROM pg_database WHERE datname='iesora'"], {
  env: pgEnv,
  encoding: 'utf8',
})
if (check.status !== 0) throw Error(check.error?.message || check.stderr)
if (check.stdout.trim() !== '1') run('psql', [...args, '-c', 'CREATE DATABASE iesora'], { env: pgEnv })
const localUrl = 'postgresql://iesora:' + pwd + '@' + host + ':' + port + '/iesora'
if (existsSync(env)) {
  const current = readFileSync(env, 'utf8')
  if (current.includes('DATABASE_URL=' + localUrl + '\n')) {
    writeFileSync(
      env,
      current.replace(
        'DATABASE_URL=' + localUrl + '\n',
        'DATABASE_URL=' + localUrl + '?schema=iesora_v1\n',
      ),
    )
  }
} else {
  const url = localUrl + '?schema=iesora_v1'
  writePrivate(
    env,
    '# iesora-project-local\nDATABASE_URL=' + url + '\nJWT_SECRET=' + secret() + '\nDEMO_AUTH=true\n',
  )
}
console.log('Iesora PostgreSQL ready on ' + host + ':' + port)
