// Local integration gateway. No third-party relay, no production identities, no public interface.
import { createServer, request } from 'node:https'
import http from 'node:http'
import { execFileSync } from 'node:child_process'
import { homedir, networkInterfaces } from 'node:os'
import {
  unlinkSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  existsSync,
  statSync,
  lstatSync,
} from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes, randomInt, timingSafeEqual, X509Certificate } from 'node:crypto'
import { strict as check } from 'node:assert'

process.umask(0o077)
const project = fileURLToPath(new URL('../', import.meta.url))
const privateDir = process.env.IESORA_LAB_HOME || join(homedir(), '.local/share/iesora/lab')
const assets = join(project, '.local/mobile-lab')
const port = 4319
const secret = (name) => join(privateDir, name)
const local = (v) => /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(v)
const interfaces = networkInterfaces()
const candidates = Object.entries(interfaces)
  .filter(([key]) => /^(en\d+|eth\d+|wl\w+)$/.test(key))
  .flatMap(([, list]) =>
    list.filter((r) => r.family === 'IPv4' && !r.internal && local(r.address)).map((r) => r.address),
  )
const address = process.env.IESORA_LAN_IP || candidates[0]
const hosts = [...new Set([...(address ? [address] : []), '10.0.2.2', '127.0.0.1'])]
check(!address || candidates.includes(address), 'Set IESORA_LAN_IP to a private address of this machine')
const cmd = process.argv[2]
const openssl = (...args) =>
  execFileSync('openssl', args, { cwd: privateDir, stdio: ['ignore', 'pipe', 'pipe'] })
function prepare() {
  mkdirSync(privateDir, { recursive: true, mode: 0o700 })
  check(
    !lstatSync(privateDir).isSymbolicLink() && (statSync(privateDir).mode & 0o077) === 0,
    'Private lab directory must have mode 0700',
  )
  if (!existsSync(secret('anchor.pem'))) {
    check(
      !existsSync(secret('anchor.key')),
      'Preserve the existing lab key. Restore its matching certificate.',
    )
    openssl(
      'req',
      '-x509',
      '-nodes',
      '-newkey',
      'rsa:3072',
      '-sha256',
      '-days',
      '3650',
      '-keyout',
      'anchor.key',
      '-out',
      'anchor.pem',
      '-subj',
      '/CN=Iesora private testing root',
      '-addext',
      'basicConstraints=critical,CA:TRUE,pathlen:0',
      '-addext',
      'keyUsage=critical,keyCertSign,cRLSign',
    )
  }
  const anchor = readFileSync(secret('anchor.pem'))
  check(existsSync(secret('anchor.key')))
  const manifest = JSON.stringify({ hosts, port })
  const previous = existsSync(secret('network.json')) ? readFileSync(secret('network.json'), 'utf8') : null
  const serverExpires = existsSync(secret('server.pem'))
    ? Date.parse(new X509Certificate(readFileSync(secret('server.pem'))).validTo)
    : 0
  if (previous !== manifest || serverExpires < Date.now() + 86400000 * 7) {
    const ext = [
      'subjectAltName=' + hosts.map((ip) => 'IP:' + ip).join(','),
      'extendedKeyUsage=serverAuth',
      'basicConstraints=critical,CA:FALSE',
      'keyUsage=critical,digitalSignature,keyEncipherment',
    ].join('\n')
    writeFileSync(secret('server.ext'), ext + '\n')
    openssl(
      'req',
      '-nodes',
      '-new',
      '-newkey',
      'rsa:2048',
      '-keyout',
      'server.key',
      '-out',
      'server.csr',
      '-subj',
      '/CN=Iesora private test device',
    )
    openssl(
      'x509',
      '-req',
      '-sha256',
      '-days',
      '180',
      '-in',
      'server.csr',
      '-CA',
      'anchor.pem',
      '-CAkey',
      'anchor.key',
      '-CAcreateserial',
      '-extfile',
      'server.ext',
      '-out',
      'server.pem',
    )
    writeFileSync(secret('network.json'), manifest)
  }
  openssl('verify', '-CAfile', 'anchor.pem', '-verify_ip', '127.0.0.1', 'server.pem')
  mkdirSync(assets, { recursive: true })
  // Only public certificate material goes in an internal build.
  writeFileSync(join(assets, 'iesora-lab.cer'), new X509Certificate(anchor).raw)
  writeFileSync(join(assets, 'network.json'), manifest)
  console.log('Prepared an app-scoped CA and HTTPS address list. No system trust changes.')
}
const allowedUsers = ['student', 'agent1', 'agent2', 'agent3']
const apiPort = Number(process.env.IESORA_API_PORT || 4311)
check(Number.isSafeInteger(apiPort) && apiPort > 0 && apiPort < 65536)
const upstream = 'http://127.0.0.1:' + apiPort
const json = (res, status, value) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(value))
}
const reject = (res, status = 403) =>
  json(res, status, { error: { code: 'forbidden', message: 'Internal test only' } })
async function body(req) {
  let n = 0
  const chunks = []
  for await (const chunk of req) {
    n += chunk.length
    if (n > 2048) throw Error('Request too large')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}
const same = (a, b) =>
  typeof a === 'string' &&
  Buffer.byteLength(a) === Buffer.byteLength(b) &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b))
async function serve(test) {
  const lan = process.argv.includes('--lan')
  check(!lan || (!test && !process.argv.includes('--loopback')), 'Choose only one network interface')
  const bind = lan ? address : '127.0.0.1'
  check(bind, 'No private network interface. Use --loopback for a simulator.')
  check(
    existsSync(secret('server.key')) && existsSync(secret('server.pem')),
    'Run npm run mobile:prepare-lab first',
  )
  const meta = JSON.parse(readFileSync(secret('network.json'), 'utf8'))
  check(
    meta.hosts.includes(bind),
    '当前 Wi-Fi 地址与内测包不一致。请回到原网络，或为新地址重新生成内测包。',
  )
  check(
    Date.parse(new X509Certificate(readFileSync(secret('server.pem'))).validTo) > Date.now(),
    '测试证书已到期，请在原电脑执行 npm run mobile:prepare-lab 续期。',
  )
  const base = 'https://' + bind + ':' + port
  const code = String(randomInt(10000000, 100000000))
  const token = randomBytes(32).toString('hex')
  const prefix = '/p/' + token
  const activeAccess = new Set()
  const activeRefresh = new Set()
  const cookieId = (s) => /(?:^|;\s*)iesora_refresh=([\w-]+)/.exec(s || '')?.[1]
  const secureCookie = (cookie) => {
    const value = cookieId(cookie)
    if (value) activeRefresh.add(value)
    return cookie.replace('Path=/api/v1/auth', 'Path=' + prefix + '/api/v1/auth') + '; Secure'
  }
  const issued = Date.now()
  const attempts = new Map()
  let totalAttempts = []
  const health = await fetch(upstream + '/api/v1/health', {
    signal: AbortSignal.timeout(5000),
    redirect: 'error',
  })
  check(health.ok && (await health.json()).ok === true, 'Start the local Iesora API first')

  const server = createServer(
    {
      cert: readFileSync(secret('server.pem')),
      key: readFileSync(secret('server.key')),
      minVersion: 'TLSv1.2',
    },
    async (req, res) => {
      try {
        if (req.headers.origin || req.headers['sec-fetch-site'] || !req.url?.startsWith('/'))
          return reject(res)
        const host = req.headers.host
        if (!meta.hosts.some((h) => host === h + ':' + port)) return reject(res)
        const remote = req.socket.remoteAddress || ''
        if (remote !== '127.0.0.1' && !local(remote)) return reject(res)
        if (req.url === '/pair' && req.method === 'POST') {
          const recent = (attempts.get(remote) || []).filter((t) => Date.now() - t < 60000)
          attempts.set(remote, recent)
          totalAttempts = totalAttempts.filter((t) => Date.now() - t < 60000)
          if (recent.length >= 5 || totalAttempts.length >= 25 || Date.now() - issued > 30 * 60000)
            return reject(res, 429)
          totalAttempts.push(Date.now())
          recent.push(Date.now())
          const data = await body(req)
          if (!same(data.code, code)) return reject(res)
          return json(res, 200, { token })
        }
        if (!same(req.url.slice(0, prefix.length), prefix)) return reject(res)
        const path = req.url.slice(prefix.length)
        const route = path.split('?')[0]
        if (
          !/^\/api\/v1\/(?:health|i18n|lab|agents|applications|auth|contracts|discovery|files|me|media|notifications|objects|partner|properties|rates|reports|roommates|schools|shared|stations|system|threads|translations|users|viewings)(?:\/[\w-]+)*$/.test(
            route,
          )
        )
          return reject(res)
        if (/^\/api\/v1\/(?:admin|system\/admin|openapi|docs)(?:[\/?]|$)/.test(path)) return reject(res)
        if (!['GET', 'HEAD', 'POST', 'PATCH', 'DELETE', 'PUT'].includes(req.method)) return reject(res)
        if (path === '/api/v1/lab/session' && req.method === 'POST') {
          const { role, locale } = await body(req)
          if (!allowedUsers.includes(role) || !['zh', 'ja', 'en'].includes(locale)) return reject(res)
          const identity = { destination: role + '@example.test', channel: 'email' }
          const auth = (route, payload) =>
            fetch(upstream + '/api/v1/auth/' + route, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
              redirect: 'error',
              signal: AbortSignal.timeout(8000),
            })
          const requestCode = await auth('codes', identity)
          if (requestCode.status === 429)
            return json(res, 429, {
              error: { code: 'rate_limited', message: '同一测试身份每 60 秒可登录一次，每天最多 10 次。' },
            })
          if (!requestCode.ok) return reject(res, requestCode.status)
          const { previewCode } = await requestCode.json()
          if (!previewCode) return reject(res, 503)
          const signed = await auth('verify', { ...identity, code: previewCode, locale })
          if (!signed.ok) return reject(res, signed.status)
          const info = await signed.json()
          if (
            info?.user?.email !== identity.destination ||
            info.user.role !== (role === 'student' ? 'student' : 'agent') ||
            !info.accessToken
          )
            return reject(res)
          activeAccess.add(info.accessToken)
          const cookie = signed.headers.get('set-cookie')
          if (cookie) res.setHeader('Set-Cookie', secureCookie(cookie))
          return json(res, 200, info)
        }
        if (
          path.startsWith('/api/v1/auth/') &&
          !['/api/v1/auth/refresh', '/api/v1/auth/logout', '/api/v1/auth/logout-all'].includes(path)
        )
          return reject(res)
        if (route === '/api/v1/me' && req.method === 'DELETE') return reject(res)
        if (route.startsWith('/api/v1/lab/')) return reject(res)
        const access = req.headers.authorization
        if (access && (!access.startsWith('Bearer ') || !activeAccess.has(access.slice(7))))
          return reject(res, 401)
        const refresh = cookieId(req.headers.cookie)
        if (route.startsWith('/api/v1/auth/') && !activeRefresh.has(refresh)) return reject(res, 401)
        const headers = {}
        for (const field of [
          'authorization',
          'content-type',
          'content-length',
          'accept',
          'idempotency-key',
          'x-inquiry-version',
          'if-none-match',
          'if-match',
        ])
          if (req.headers[field]) headers[field] = req.headers[field]
        if (activeRefresh.has(refresh)) headers.cookie = 'iesora_refresh=' + refresh
        const proxy = http.request(
          { hostname: '127.0.0.1', port: apiPort, method: req.method, path, headers, timeout: 25000 },
          (r) => {
            for (const field of ['content-type', 'content-disposition', 'etag', 'cache-control'])
              if (r.headers[field]) res.setHeader(field, r.headers[field])
            if (r.headers['set-cookie'] && route.startsWith('/api/v1/auth/')) {
              activeRefresh.delete(refresh)
              res.setHeader('Set-Cookie', r.headers['set-cookie'].map(secureCookie))
            }
            res.setHeader('Cache-Control', 'no-store')
            res.statusCode = r.statusCode || 502
            if (
              (route.startsWith('/api/v1/files/') || route === '/api/v1/auth/refresh') &&
              r.headers['content-type']?.startsWith('application/json')
            ) {
              let raw = ''
              r.setEncoding('utf8')
              r.on('data', (data) => {
                raw += data
              })
              r.on('end', () => {
                try {
                  if (route === '/api/v1/auth/refresh' && r.statusCode === 200) {
                    const next = JSON.parse(raw).accessToken
                    if (next) activeAccess.add(next)
                  }
                } catch {
                  return reject(res, 502)
                }
                res.end(raw.replaceAll(upstream + '/api/v1/', 'https://' + host + prefix + '/api/v1/'))
              })
            } else r.pipe(res)
          },
        )
        proxy.on('timeout', () => proxy.destroy())
        proxy.on('error', () => (res.headersSent ? res.end() : reject(res, 502)))
        req.pipe(proxy)
      } catch {
        if (!res.headersSent) reject(res, 400)
        else res.end()
      }
    },
  )
  server.requestTimeout = 30000
  await new Promise((accept, fail) => {
    server.once('error', fail)
    server.listen(port, bind, accept)
  })
  if (!test) {
    // Non-interactive device tests may read the short-lived code from an owner-only file.
    // A normal developer launch prints to their terminal and never persists the code.
    if (!lan && process.argv.includes('--test-pair-file')) {
      const temp = secret('pair.test')
      writeFileSync(temp, code + '\n', { mode: 0o600, flag: 'wx' })
      const dispose = () => {
        try {
          if (readFileSync(temp, 'utf8').trim() === code) unlinkSync(temp)
        } catch {}
      }
      process.once('exit', dispose)
      for (const s of ['SIGINT', 'SIGTERM'])
        process.once(s, () => {
          dispose()
          server.closeAllConnections()
          server.close()
        })
    }
    console.log(lan ? '住晴内测连接已开启，仅供可信局域网使用。' : '住晴内测连接仅监听本机回环地址。')
    console.log('请在 30 分钟内配对。按 Ctrl+C 关闭连接并清除本次配对。')
    if (process.stdout.isTTY) console.log('配对码', code)
    else console.log('Interactive terminal required to display the pairing code.')
    return
  }
  try {
    const ca = readFileSync(secret('anchor.pem'))
    const send = (path, data, extra = {}) =>
      new Promise((ok, fail) => {
        const r = request(
          base + path,
          {
            ca,
            method: data ? 'POST' : 'GET',
            headers: { ...(data ? { 'Content-Type': 'application/json' } : {}), ...extra },
          },
          (res) => {
            const parts = []
            res.on('data', (c) => parts.push(c))
            res.on('end', () => ok([res.statusCode, Buffer.concat(parts), res.headers]))
          },
        )
        r.on('error', fail)
        r.end(data ? JSON.stringify(data) : undefined)
      })
    check.equal((await send('/api/v1/health'))[0], 403)
    check.equal((await send('/pair', { code: 'invalid' }))[0], 403)
    const [status, raw] = await send('/pair', { code })
    check.equal(status, 200)
    check.equal(JSON.parse(raw).token, token)
    for (const endpoint of [
      '/admin',
      '/auth/codes',
      '/auth/verify',
      '/auth/google',
      '/auth/codes?x=1',
      '/auth/Codes',
      '/webhooks',
      '/me/../admin',
      '/openapi.json',
    ])
      check.equal((await send(prefix + '/api/v1' + endpoint, {}))[0], 403)
    check.equal((await send(prefix + '/api/v1/lab/session', { role: 'admin', locale: 'zh' }))[0], 403)
    const [inventory, bytes] = await send(prefix + '/api/v1/discovery')
    check.equal(inventory, 200)
    check(bytes.length > 100000)
    check.equal((await send('/pair', { code }, { origin: 'https://test.invalid' }))[0], 403)
    check.equal(
      (await send(prefix + '/api/v1/me', undefined, { authorization: 'Bearer unrelated' }))[0],
      401,
    )
    check.equal(
      (await send(prefix + '/api/v1/auth/refresh', {}, { cookie: 'iesora_refresh=unrelated' }))[0],
      401,
    )
    if (process.argv.includes('--test-profiles')) {
      for (const role of allowedUsers) {
        const endpoint = prefix + '/api/v1'
        const [authStatus, response, meta] = await send(endpoint + '/lab/session', { role, locale: 'zh' })
        check.equal(authStatus, 200, 'Test profile login ' + role)
        const session = JSON.parse(response)
        const cookie = meta['set-cookie'][0]
        check(
          cookie.includes('Path=' + endpoint + '/auth') &&
            cookie.includes('Secure') &&
            cookie.includes('HttpOnly'),
        )
        const [meStatus, profile] = await send(endpoint + '/me', undefined, {
          authorization: 'Bearer ' + session.accessToken,
        })
        check.equal(meStatus, 200)
        check.equal(JSON.parse(profile).user.role, role === 'student' ? 'student' : 'agent')
        const [rotated, payload, next] = await send(
          endpoint + '/auth/refresh',
          {},
          { cookie: cookie.split(';')[0] },
        )
        check.equal(rotated, 200)
        const nextHeaders = {
          authorization: 'Bearer ' + JSON.parse(payload).accessToken,
          cookie: next['set-cookie'][0].split(';')[0],
        }
        check.equal((await send(endpoint + '/me', undefined, nextHeaders))[0], 200)
        check.equal((await send(endpoint + '/auth/logout', {}, nextHeaders))[0], 200)
      }
      console.log('Four local fixtures, session renewal and logout passed.')
    }
    console.log('Loopback TLS, pairing, gateway restrictions and catalog passed.')
  } finally {
    server.closeAllConnections()
    server.close()
  }
}
if (cmd === 'prepare') prepare()
else if (cmd === 'serve' || cmd === 'test') await serve(cmd === 'test')
else throw Error('Use prepare, serve, or test')
