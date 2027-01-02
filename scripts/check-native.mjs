import { createRequire } from 'node:module'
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
  for (const file of [
    'assets',
    'src',
    'App.tsx',
    'index.ts',
    'app.json',
    'app.config.js',
    'withNativeMap.js',
    'withPhoneLab.js',
    'native',
    'package.json',
    'tsconfig.json',
  ])
    cpSync(join(mobile, file), join(work, file), { recursive: true })
  const { expo: base } = JSON.parse(text('app.json'))
  const config = createRequire(import.meta.url)(join(work, 'app.config.js'))({ config: base })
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
  if (process.env.EXPO_PUBLIC_PACKAGED_MAP === '1') {
    const expected = readFileSync(join(root, '.local/mobile-assets/iesora-atlas.html'))
    const editor = readFileSync(join(root, '.local/mobile-assets/iesora-studio.html'))
    assert.ok(editor.length > 490000 && editor.includes('iesoraExamples'))
    assert.ok(pbx.includes('iesora-studio.html in Resources'))
    assert.ok(expected.length > 1000000)
    assert.ok(pbx.includes('iesora-atlas.html in Resources'))
    assert.ok(pbx.includes('iesora-notices.txt in Resources'))
    assert.ok(!/\brelease\s*\{[^{}]*signingConfig signingConfigs\.debug/.test(android))
    assert.ok(android.includes('Iesora: sign release separately'))
    assert.match(android, /^\s*resValue "string", "react_native_dev_server_ip", "127\.0\.0\.1"$/m)
    assert.ok(android.includes('-ffile-prefix-map='))
    for (const dest of [join('ios', ios.slice(0, -10)), 'android/app/src/main/assets']) {
      assert.ok(readFileSync(join(work, dest, 'iesora-studio.html')).equals(editor))
      assert.ok(readFileSync(join(work, dest, 'iesora-atlas.html')).equals(expected))
      assert.ok(text(join(dest, 'iesora-notices.txt')).includes('OpenStreetMap'))
    }
    const manifest = text('android/app/src/main/AndroidManifest.xml')
    assert.ok(manifest.includes('android:allowBackup="false"'))
    assert.ok(!text(plistPath).includes('NSFaceIDUsageDescription'))
    const edition = process.env.EXPO_PUBLIC_EDITION
    if (edition) {
      const env = text('ios/.xcode.env')
      assert.ok(env.includes('export EXPO_PUBLIC_EDITION=' + edition + '\n'))
      assert.ok(env.includes('export EXPO_PUBLIC_PACKAGED_MAP=1\n'))
    }
    const lab = edition === 'internal'
    assert.equal(manifest.includes('@xml/iesora_lab'), lab)
    assert.equal(pbx.includes('IesoraLab.m in Sources'), lab)
    assert.equal(pbx.includes('iesora-lab.cer in Resources'), lab)
    assert.equal(text(plistPath).includes('NSLocalNetworkUsageDescription'), lab)
    if (lab) {
      const anchor = readFileSync(join(root, '.local/mobile-lab/iesora-lab.cer'))
      assert.ok(readFileSync(join(work, 'android/app/src/main/res/raw/iesora_lab.cer')).equals(anchor))
      assert.ok(readFileSync(join(work, 'ios', ios.slice(0, -10), 'iesora-lab.cer')).equals(anchor))
    }
    console.log('Verified embedded atlas in both projects and unsigned Android release template')
  }
  console.log('Verified Expo prebuild for iOS and Android', config.version, config.android.package)
} finally {
  // Only the fresh, private directory created by mkdtempSync above.
  rmSync(work, { recursive: true, force: true })
}
