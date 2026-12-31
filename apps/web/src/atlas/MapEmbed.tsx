import { useEffect, useState } from 'react'
import { atlasFrame, readAtlasMessage, type AtlasEvent, type AtlasFrame } from '@iesora/shared'
import AtlasMap from './AtlasMap'

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage: (data: string) => void }
  }
}
const parentOrigin = () => {
  try {
    return new URL(document.referrer).origin
  } catch {
    return undefined
  }
}
// The embed has no login state or network access to the API. It accepts only validated map data.
function emit(action: AtlasEvent) {
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(action))
  else if (window.parent !== window && parentOrigin()) window.parent.postMessage(action, parentOrigin()!)
}
export default function MapEmbed() {
  const [frame, set] = useState<AtlasFrame>()
  useEffect(() => {
    let acknowledged = false
    const receive = (message: Event) => {
      const e = message as MessageEvent<unknown>
      if (!window.ReactNativeWebView && (e.source !== window.parent || e.origin !== parentOrigin())) return
      const data = atlasFrame.safeParse(readAtlasMessage(e.data))
      if (data.success) {
        set(data.data)
        acknowledged = true
      }
    }
    window.addEventListener('message', receive)
    // Android dispatches messages on document, iOS on window.
    document.addEventListener('message', receive)
    emit({ action: 'ready' })
    // A warm iframe can mount before its native/web parent has subscribed.
    const ping = window.setInterval(() => {
      if (!acknowledged) emit({ action: 'ready' })
      else window.clearInterval(ping)
    }, 500)
    return () => {
      window.clearInterval(ping)
      window.removeEventListener('message', receive)
      document.removeEventListener('message', receive)
    }
  }, [])
  const dark = !!frame?.dark
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])
  return <div className="am-embed">{frame && <AtlasMap frame={frame} emit={emit} />}</div>
}
