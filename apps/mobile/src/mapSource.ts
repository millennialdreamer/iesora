// A native navigation must stay on the map. Android WebMessageListener can
// supply just a source origin, so that path also requires a verified main URL.
const canonicalFile = (value: string) =>
  value
    .replace(/^file:\/+(?:private\/)?var\//, 'file:///var/')
    .replace(/^file:\/+android_asset\//, 'file:///android_asset/')

export function mapDocument(url: string, endpoint: string) {
  return (
    url === endpoint || (endpoint.startsWith('file:///') && canonicalFile(url) === canonicalFile(endpoint))
  )
}

export function mapSender(url: string, endpoint: string, loaded: boolean, android: boolean) {
  if (mapDocument(url, endpoint)) return true
  if (!loaded || !android) return false
  if (
    endpoint === 'file:///android_asset/iesora-atlas.html' ||
    endpoint === 'file:///android_asset/iesora-studio.html'
  )
    return url === 'null' || url === 'file://' || url === 'file:' || url === 'file:///'
  const host = /^https?:\/\/[^/]+/.exec(endpoint)?.[0]
  return !!host && (url === host || url === host + '/')
}

export function isMapCredit(url: string) {
  return /^https:\/\/(?:www\.openstreetmap\.org\/copyright|(?:openfreemap\.org|openmaptiles\.org|disaportal\.gsi\.go\.jp)\/?)$/.test(
    url,
  )
}
