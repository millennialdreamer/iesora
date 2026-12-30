import { createServer } from 'node:http'
import { createApp } from './app.js'
import { config } from './config.js'
import { db } from './db.js'
import { attachSockets } from './chat.js'
import { tick } from './jobs.js'
import { hour } from './core.js'
const server = createServer(createApp())
const sockets = attachSockets(server)
await db.$connect()
async function scheduled() {
  try {
    console.log('Hourly housekeeping', await tick())
  } catch (e) {
    console.error('Housekeeping failed', e instanceof Error ? e.name : 'database')
  }
}
await scheduled()
// Align the first scan to the next full hour, including midnight in Tokyo.
let timer: NodeJS.Timeout
function next() {
  timer = setTimeout(
    async () => {
      await scheduled()
      next()
    },
    hour - (Date.now() % hour),
  )
  timer.unref()
}
next()
server.listen(config.PORT, config.HOST, () =>
  console.log('Iesora v1 listening at http://' + config.HOST + ':' + config.PORT + '/api/v1'),
)
async function close() {
  clearTimeout(timer)
  for (const ws of sockets.clients) ws.terminate()
  sockets.close()
  server.close(async () => {
    await db.$disconnect()
  })
}
process.once('SIGTERM', close)
process.once('SIGINT', close)
