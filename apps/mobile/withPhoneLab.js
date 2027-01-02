const { IOSConfig, withXcodeProject, withAndroidManifest, AndroidConfig } = require('expo/config-plugins')
const { mkdirSync, copyFileSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')
const { isIPv4 } = require('node:net')

// Internal builds trust one private CA only for the configured Mac, never globally.
module.exports = function withPhoneLab(config) {
  const { hosts, port } = config.extra.iesoraLab
  if (
    port !== 4319 ||
    !hosts.length ||
    !hosts.every(
      (ip) => isIPv4(ip) && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|127\.0\.0\.1$)/.test(ip),
    )
  )
    throw Error('Expected the private lab addresses')
  const anchor = (root) => join(root, '../../.local/mobile-lab/iesora-lab.cer')
  config.ios.infoPlist.IesoraLabHosts = hosts
  config.ios.infoPlist.IesoraLabPort = port
  config = withXcodeProject(config, (mod) => {
    const { projectRoot, platformProjectRoot } = mod.modRequest
    const name = IOSConfig.XcodeUtils.getProjectName(projectRoot)
    const out = join(platformProjectRoot, name)
    const ref = (file) => ({
      filepath: name + '/' + file,
      groupName: name,
      project: mod.modResults,
      isBuildFile: true,
    })
    copyFileSync(anchor(projectRoot), join(out, 'iesora-lab.cer'))
    copyFileSync(join(projectRoot, 'native/IesoraLab.m'), join(out, 'IesoraLab.m'))
    IOSConfig.XcodeUtils.addResourceFileToGroup(ref('iesora-lab.cer'))
    IOSConfig.XcodeUtils.addBuildSourceFileToGroup(ref('IesoraLab.m'))
    return mod
  })
  return withAndroidManifest(config, (mod) => {
    const { projectRoot, platformProjectRoot } = mod.modRequest
    const out = join(platformProjectRoot, 'app/src/main/res')
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults)
    app.$['android:networkSecurityConfig'] = '@xml/iesora_lab'
    app.$['android:usesCleartextTraffic'] = 'false'
    mkdirSync(join(out, 'xml'), { recursive: true })
    mkdirSync(join(out, 'raw'), { recursive: true })
    copyFileSync(anchor(projectRoot), join(out, 'raw/iesora_lab.cer'))
    const domains = hosts.map((ip) => '<domain includeSubdomains="false">' + ip + '</domain>').join('\n')
    writeFileSync(
      join(out, 'xml/iesora_lab.xml'),
      '<?xml version="1.0" encoding="utf-8"?>\n<network-security-config>\n<domain-config cleartextTrafficPermitted="false">\n' +
        domains +
        '\n<trust-anchors><certificates src="@raw/iesora_lab"/></trust-anchors>\n</domain-config>\n</network-security-config>\n',
    )
    return mod
  })
}
