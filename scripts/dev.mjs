import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url))
const bin = join(root, 'node_modules', '.bin')
const children = []
let closing = false
function launch(name, args, dir) {
  const child = spawn(join(bin, name), args, {
    cwd: join(root, dir),
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })
  children.push(child)
  child.once('error', (err) => {
    console.error(err)
    close(1)
  })
  child.once('exit', (code) => {
    if (!closing) close(code ?? 1)
  })
}
function close(code) {
  if (closing) return
  closing = true
  for (const child of children) if (child.exitCode === null) child.kill('SIGTERM')
  process.exitCode = code
}
process.on('SIGINT', () => close(0))
process.on('SIGTERM', () => close(0))
launch('tsc', ['--watch', '--preserveWatchOutput'], 'packages/shared')
launch('tsx', ['watch', 'dev/server.ts'], 'apps/api')
launch('vite', [], 'apps/web')
