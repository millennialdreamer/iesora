// "experience" and "internal" must coexist on the same phone. No credentials are bundled.
module.exports = ({ config }) => {
  const edition = process.env.EXPO_PUBLIC_EDITION
  const packaged = process.env.EXPO_PUBLIC_PACKAGED_MAP === '1'
  if (edition && !['experience', 'internal'].includes(edition)) throw Error('Unknown Iesora edition')
  if (!packaged && !edition) return config
  const internal = edition === 'internal'
  const identifier = internal ? 'app.iesora.internal' : config.ios.bundleIdentifier
  const name = internal ? '住晴内测 Iesora' : edition ? '住晴体验 Iesora' : config.name
  const plugins = (config.plugins || []).map((item) =>
    item === 'expo-secure-store' ? [item, { faceIDPermission: false }] : item,
  )
  if (packaged) plugins.push('./withNativeMap.js')
  const extra = { ...config.extra }
  if (internal && packaged) {
    const { readFileSync } = require('node:fs')
    const { join } = require('node:path')
    extra.iesoraLab = JSON.parse(
      readFileSync(join(__dirname, '../../.local/mobile-lab/network.json'), 'utf8'),
    )
    plugins.push('./withPhoneLab.js')
  }
  return {
    ...config,
    extra,
    name,
    ios: {
      ...config.ios,
      bundleIdentifier: identifier,
      infoPlist: {
        ...config.ios.infoPlist,
        LSMinimumSystemVersion: '15.1',
        ...(internal && {
          NSLocalNetworkUsageDescription: '连接你配对的住晴测试服务器，查看房源、咨询和预约。',
        }),
      },
    },
    android: {
      ...config.android,
      package: identifier,
      allowBackup: false,
      blockedPermissions: [
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        'android.permission.VIBRATE',
      ],
    },
    plugins,
  }
}
