const { getDefaultConfig } = require('expo/metro-config')
const { resolve } = require('node:path')

const config = getDefaultConfig(__dirname)
// Expo inlines EXPO_PUBLIC_* in the JS transform. Two worktrees can use the same
// Metro cache, so different build targets must never reuse transformed modules.
const { createHash } = require('node:crypto')
const settings = Object.keys(process.env)
  .filter((key) => key.startsWith('EXPO_PUBLIC_'))
  .sort()
  .map((key) => [key, process.env[key]])
config.cacheVersion += '-iesora-' + createHash('sha256').update(JSON.stringify(settings)).digest('hex')
const upstream = config.resolver.resolveRequest
const fixtures = resolve(__dirname, '../api/prisma/places.ts')
// This fixture is also compiled for Node ESM, where its relative import ends in .js.
// Resolve only that literal reference to the same TypeScript source used on Web.
config.resolver.resolveRequest = (ctx, name, platform) => {
  const target = name === './rooms.js' && ctx.originModulePath === fixtures ? './rooms.ts' : name
  return (upstream || ctx.resolveRequest)(ctx, target, platform)
}
module.exports = config
