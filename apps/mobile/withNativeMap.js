const { IOSConfig, withXcodeProject, withAppBuildGradle } = require('expo/config-plugins')
const { mkdirSync, copyFileSync, existsSync, readFileSync, writeFileSync } = require('node:fs')
const { dirname, join } = require('node:path')
const resources = ['iesora-atlas.html', 'iesora-studio.html', 'iesora-notices.txt']

function install(root, directory, name) {
  const destination = join(directory, name)
  const source = join(root, '../../.local/mobile-assets', name)
  if (!existsSync(source)) throw Error('Build the embedded map first with npm run native:map')
  mkdirSync(dirname(destination), { recursive: true })
  copyFileSync(source, destination)
}

module.exports = function withNativeMap(config) {
  config = withXcodeProject(config, (mod) => {
    const { projectRoot, platformProjectRoot } = mod.modRequest
    const group = IOSConfig.XcodeUtils.getProjectName(projectRoot)
    // Archive from Finder/Xcode has no shell exports. Keep the chosen edition in the generated
    // workspace, also used by the Expo Constants build phase. No machine-specific paths or secrets.
    const edition = process.env.EXPO_PUBLIC_EDITION
    if (edition === 'internal' || edition === 'experience') {
      const path = join(platformProjectRoot, '.xcode.env')
      const source = existsSync(path)
        ? readFileSync(path, 'utf8')
        : 'export NODE_BINARY=$(command -v node)\n'
      const clean = source.replace(/# Iesora variant start[\s\S]*?# Iesora variant end\n?/g, '').trimEnd()
      writeFileSync(
        path,
        clean +
          '\n# Iesora variant start\nexport EXPO_NO_DOTENV=1\nexport EXPO_PUBLIC_PACKAGED_MAP=1\nexport EXPO_PUBLIC_EDITION=' +
          edition +
          '\n# Iesora variant end\n',
      )
    }
    for (const name of resources) {
      install(projectRoot, join(platformProjectRoot, group), name)
      IOSConfig.XcodeUtils.addResourceFileToGroup({
        filepath: group + '/' + name,
        groupName: group,
        project: mod.modResults,
        isBuildFile: true,
      })
    }
    return mod
  })

  return withAppBuildGradle(config, (mod) => {
    const { projectRoot, platformProjectRoot } = mod.modRequest
    for (const name of resources)
      install(projectRoot, join(platformProjectRoot, 'app/src/main/assets'), name)
    // The SDK 54 template signs Release builds using its public debug key. Never ship that key.
    // Build unsigned here, then use apksigner outside Gradle with private credentials.
    const marker = '// Iesora: sign release separately'
    const file = mod.modResults.contents
    const pattern = /(\brelease\s*\{[^{}]*?)signingConfig signingConfigs\.debug/
    if (!file.includes(marker) && !pattern.test(file))
      throw Error('Review the Android release signing configuration')
    const release = file.replace(pattern, '$1' + marker)
    // React Native injects the build machine's LAN IP into defaultConfig, even in a
    // Release. Neither edition uses Metro. Internal HTTPS addresses are separate.
    const privacy = [
      marker,
      '            resValue "string", "react_native_dev_server_ip", "127.0.0.1"',
      '            resValue "string", "catalyst_change_bundle_location_input_hint", "localhost:8081"',
      '            externalNativeBuild {',
      '                cmake {',
      '                    cppFlags "-ffile-prefix-map=" + gradle.gradleUserHomeDir.absolutePath + "=/gradle"',
      '                    cppFlags "-ffile-prefix-map=" + rootDir.absolutePath + "=/app"',
      '                }',
      '            }',
    ].join('\n')
    mod.modResults.contents = release.includes('react_native_dev_server_ip')
      ? release
      : release.replace(marker, privacy)
    return mod
  })
}
