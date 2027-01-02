import { createRequire } from 'node:module'
// Inspect compiled outputs, not the source project. Works on a signed APK or on an Xcode .app.
import { strict as check } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const { expo: base } = JSON.parse(readFileSync(join(root, 'apps/mobile/app.json'), 'utf8'))
const expo = createRequire(import.meta.url)(join(root, 'apps/mobile/app.config.js'))({ config: base })
const [, , path, flag] = process.argv
check(path && (!flag || flag === '--unsigned-ios'), 'Pass a signed .apk or a .app [--unsigned-ios]')
const file = resolve(path)
const unsigned = flag === '--unsigned-ios'
const apk = file.endsWith('.apk')
check(apk ? !unsigned && statSync(file).isFile() : file.endsWith('.app') && statSync(file).isDirectory())
const command = (bin, args) => execFileSync(bin, args, { maxBuffer: 48 * 1024 * 1024 })
const run = (bin, ...args) => command(bin, args).toString().trim()
const hash = (input) => createHash('sha256').update(input).digest('hex')
const files = apk ? run('unzip', '-Z1', file).split('\n') : readdirSync(file, { recursive: true })
const read = (path) => (apk ? command('unzip', ['-p', file, path]) : readFileSync(join(file, path)))
check(
  !files.some((name) => /(^|\/)(\.env($|\.)|\.git\/)|\.(p12|p8|jks|keystore|pem|map)$/i.test(name)),
  'Private or development file embedded',
)
for (const name of ['iesora-atlas.html', 'iesora-studio.html', 'iesora-notices.txt']) {
  const expected = readFileSync(join(root, '.local/mobile-assets', name))
  check(expected.equals(read((apk ? 'assets/' : '') + name)), 'Wrong or missing ' + name)
}
const bundle = read(apk ? 'assets/index.android.bundle' : 'main.jsbundle')
check(bundle.subarray(0, 8).toString('hex') === 'c61fbc03c103191f', 'Hermes Release bytecode required')
check(bundle.includes('iesora-atlas.html'), 'Packaged map is not referenced')
check(bundle.includes('iesora-studio.html'), 'Packaged room is not referenced')
const internal = expo.ios.bundleIdentifier === 'app.iesora.internal'
const experience = process.env.EXPO_PUBLIC_EDITION === 'experience'
if (internal || experience) {
  check.equal(bundle.includes('iesora.experience.v1'), experience, 'Wrong offline entry in JS')
  check.equal(bundle.includes('iesora.lab.v1'), internal, 'Wrong paired entry in JS')
  check.equal(bundle.includes('/lab/session'), internal, 'Wrong test account flow in JS')
  if (!apk) {
    check.equal(files.includes('iesora-lab.cer'), internal, 'Wrong iOS trust scope')
    check.equal(read('Iesora').includes('IesoraLabProtocol'), internal, 'Wrong iOS protocol implementation')
    const config = files.find((f) => f.endsWith('/app.config') || f === 'app.config')
    check(config, 'Missing Expo manifest')
    check.equal(read(config).includes('iesoraLab'), internal, 'Wrong Expo network configuration')
    if (internal)
      check(read('iesora-lab.cer').equals(readFileSync(join(root, '.local/mobile-lab/iesora-lab.cer'))))
  } else {
    const data = run(
      'python3',
      '-c',
      `import zipfile,sys,hashlib
with zipfile.ZipFile(sys.argv[1]) as z:
    for n in z.namelist():
        if n.endswith('.cer'): print(hashlib.sha256(z.read(n)).hexdigest())`,
      file,
    )
    if (internal)
      check(
        data.includes(hash(readFileSync(join(root, '.local/mobile-lab/iesora-lab.cer')))),
        'Missing lab CA',
      )
    else check(!data, 'Unexpected certificate in experience app')
  }
}
for (const marker of [
  'BEGIN PRIVATE KEY',
  'DEMO_AUTH',
  '@example.test',
  'DATABASE_URL',
  'previewCode',
  'local-google-identity',
  'demoCode',
]) {
  check(
    !['utf8', 'utf16le'].some((enc) => bundle.includes(Buffer.from(marker, enc))),
    'Development marker in app code',
  )
}
// aapt2 shortens image and font names in optimized builds. Verify bytes, not names.
const expectedPhotos = ['photos', 'rooms'].flatMap((dir) =>
  readdirSync(join(root, 'apps/web/public', dir))
    .filter((f) => f.endsWith('.webp'))
    .map((f) => join(root, 'apps/web/public', dir, f)),
)
const fonts = [
  'apps/mobile/assets/fonts/sans-black.ttf',
  'apps/mobile/assets/fonts/serif-bold.ttf',
  'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf',
].map((f) => join(root, f))
const resources = apk
  ? run(
      'python3',
      '-c',
      `import zipfile,hashlib,sys
with zipfile.ZipFile(sys.argv[1]) as z:
    for name in z.namelist():
        if name.endswith(('.webp','.ttf')):print(hashlib.sha256(z.read(name)).hexdigest())`,
      file,
    ).split('\n')
  : files.filter((f) => /\.(webp|ttf)$/.test(f)).map((f) => hash(read(f)))
for (const f of [...expectedPhotos, ...fonts]) {
  const index = resources.indexOf(hash(readFileSync(f)))
  check(index !== -1, 'Missing or changed media: ' + f.split('/').at(-1))
  resources.splice(index, 1)
}
if (process.env.EXPO_PUBLIC_EDITION === 'experience') {
  check(bundle.includes('iesora.experience.v1'), 'Missing demo entry')
  check(!files.some((f) => f.includes('iesora-lab')), 'Unexpected lab resources')
}
if (apk) {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT
  check(sdk, 'Set ANDROID_HOME')
  const tool = (bin, ...args) =>
    run(join(sdk, 'build-tools', process.env.IESORA_BUILD_TOOLS || '36.0.0', bin), ...args)
  const metadata = tool('aapt', 'dump', 'badging', file)
  const compiledStrings = tool('aapt2', 'dump', 'resources', file)
  check(
    /string\/react_native_dev_server_ip\s+\(\) "127\.0\.0\.1"/.test(compiledStrings),
    'Release contains developer host',
  )
  check(
    /string\/catalyst_change_bundle_location_input_hint\s+\(\) "localhost:8081"/.test(compiledStrings),
    'Release contains developer host hint',
  )
  check(
    metadata.includes("package: name='" + expo.android.package + "'") &&
      metadata.includes("versionName='" + expo.version + "'") &&
      metadata.includes("versionCode='" + expo.android.versionCode + "'") &&
      metadata.includes("application-label:'" + expo.name + "'"),
    'Unexpected package or version',
  )
  check(
    metadata.includes('launchable-activity:') && metadata.includes("'arm64-v8a'"),
    'Missing launcher or arm64 support',
  )
  check(
    !/application-debuggable|SYSTEM_ALERT_WINDOW|WRITE_EXTERNAL_STORAGE|READ_EXTERNAL_STORAGE|REQUEST_INSTALL_PACKAGES/.test(
      metadata,
    ),
    'Development flag or unnecessary permissions',
  )
  tool('zipalign', '-c', '-P', '16', '4', file)
  const sign = tool('apksigner', 'verify', '--verbose', '--print-certs', file)
  check(
    /Verified using v[23] scheme[^\n]*: true/.test(sign) && !sign.includes('Android Debug'),
    'Release signing required',
  )
  const fingerprint = sign.match(/Signer #1 certificate SHA-256 digest: ([\da-f]+)/i)?.[1]
  check(fingerprint?.length === 64, 'No signer digest')
  if (process.env.IESORA_SIGNER_SHA256)
    check(fingerprint === process.env.IESORA_SIGNER_SHA256, 'Wrong signer')
  console.log('Signed Android release', expo.android.package, expo.version)
  console.log('Public signing certificate SHA-256', fingerprint)
  console.log('APK SHA-256', hash(readFileSync(file)))
} else {
  const info = (key) => run('plutil', '-extract', key, 'raw', '-o', '-', join(file, 'Info.plist'))
  check.equal(info('CFBundleIdentifier'), expo.ios.bundleIdentifier)
  check.equal(info('CFBundleShortVersionString'), expo.version)
  check.equal(info('CFBundleVersion'), expo.ios.buildNumber)
  check.equal(info('CFBundleDisplayName'), expo.name)
  check(
    run('lipo', '-archs', join(file, info('CFBundleExecutable')))
      .split(' ')
      .includes('arm64'),
  )
  check.equal(info('DTPlatformName'), 'iphoneos')
  if (!unsigned) {
    check(existsSync(join(file, 'embedded.mobileprovision')), 'Missing iOS provisioning profile')
    run('codesign', '--verify', '--deep', '--strict', file)
  }
  console.log(
    unsigned ? 'UNSIGNED iOS compilation check only, cannot install' : 'Signature verified for iOS',
    expo.ios.bundleIdentifier,
    expo.version,
    'min',
    info('MinimumOSVersion'),
  )
}
console.log('Verified Hermes, map, notices, fonts and', expectedPhotos.length, 'sample images')
