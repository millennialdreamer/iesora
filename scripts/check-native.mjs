import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const root = fileURLToPath(new URL('../', import.meta.url)),
  mobile = join(root, 'apps/mobile')
const scratch = join(root, '.local')
mkdirSync(scratch, { recursive: true })
const work = mkdtempSync(join(scratch, 'native-check-'))
const text = (file) => readFileSync(join(work, file), 'utf8')
try {
  for (const file of ['assets', 'src', 'App.tsx', 'index.ts', 'app.json', 'package.json', 'tsconfig.json'])
    cpSync(join(mobile, file), join(work, file), { recursive: true })
  const { expo: config } = JSON.parse(text('app.json'))
  const result = spawnSync(
    process.execPath,
    [
      resolve(root, 'node_modules/expo/bin/cli'),
      'prebuild',
      '--no-install',
      '--platform',
      'all',
      '--template',
      resolve(root, 'node_modules/expo/template.tgz'),
    ],
    {
      cwd: work,
      env: { ...process.env, EXPO_OFFLINE: '1', EXPO_NO_TELEMETRY: '1', CI: '1' },
      stdio: 'inherit',
    },
  )
  if (result.error) throw result.error
  assert.equal(result.status, 0, 'Expo prebuild')
  const ios = readdirSync(join(work, 'ios')).find((name) => name.endsWith('.xcodeproj'))
  assert.ok(ios)
  const pbx = text(join('ios', ios, 'project.pbxproj')),
    plistPath = join('ios', ios.slice(0, -10), 'Info.plist')
  assert.ok(pbx.includes(config.ios.bundleIdentifier))
  assert.ok(text(plistPath).includes(config.version))
  const android = text('android/app/build.gradle')
  assert.ok(android.includes(config.android.package) && android.includes(config.version))
  assert.ok(existsSync(join(work, 'android/app/src/main/AndroidManifest.xml')))
  assert.ok(
    existsSync(join(work, 'android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.webp')) ||
      existsSync(join(work, 'android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png')),
  )
  console.log('Verified Expo prebuild for iOS and Android', config.version, config.android.package)
} finally {
  // Only the fresh, private directory created by mkdtempSync above.
  rmSync(work, { recursive: true, force: true })
}
