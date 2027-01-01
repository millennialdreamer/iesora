import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { type AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import type { WebSocketServer } from 'ws'
import { initialize, dispose } from './isolated.js'

let server: Server | undefined
let sockets: WebSocketServer | undefined
try {
  await initialize()
  const { development, currentOtp } = await import('../dev/local.js')
  development()
  const { createApp } = await import('../src/app.js')
  const { attachSockets } = await import('../src/chat.js')
  const { sendDue } = await import('../src/inquiries.js')
  await sendDue()
  server = createApp().listen(0, '127.0.0.1')
  sockets = attachSockets(server)
  await once(server, 'listening')
  const api = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/v1'
  const child = spawn(
    'vitest',
    ['run', '--maxWorkers', '1', '--minWorkers', '1', ...process.argv.slice(2)],
    {
      cwd: '../web',
      stdio: 'inherit',
      env: {
        ...process.env,
        VITE_API_URL: api,
        API_ORIGIN: new URL(api).origin,
        EXPO_PUBLIC_API_URL: api,
        IESORA_TEST_OTP: await currentOtp(),
        DEBUG_PRINT_LIMIT: '1300',
      },
    },
  )
  const [code] = await once(child, 'exit')
  if (code !== 0) process.exitCode = 1
} finally {
  sockets?.clients.forEach((s) => s.terminate())
  sockets?.close()
  if (server) await new Promise<void>((resolve) => server!.close(() => resolve()))
  await dispose()
}
