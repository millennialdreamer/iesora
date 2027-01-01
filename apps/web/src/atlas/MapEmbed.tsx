import { useEffect, useState } from 'react'
import { decodeMapInput, type AtlasEvent, type AtlasFrame } from '@iesora/shared'
import AtlasMap from './AtlasMap'
import { LentLook } from '../looks/look'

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
    let previous: AtlasFrame | undefined
    const receive = (message: Event) => {
      const e = message as MessageEvent<unknown>
      if (!window.ReactNativeWebView && (e.source !== window.parent || e.origin !== parentOrigin())) return
      const data = decodeMapInput(e.data, previous)
      if (data) {
        previous = data
        set(data)
        acknowledged = true
      }
    }
    window.addEventListener('message', receive)
    // Android dispatches messages on document, iOS on window.
    document.addEventListener('message', receive)
    emit({ action: 'ready', partial: true })
    // A warm iframe can mount before its native/web parent has subscribed.
    const ping = window.setInterval(() => {
      if (!acknowledged) emit({ action: 'ready', partial: true })
      else window.clearInterval(ping)
    }, 500)
    return () => {
      window.clearInterval(ping)
      window.removeEventListener('message', receive)
      document.removeEventListener('message', receive)
    }
  }, [])
  const dark = !!frame?.dark,
    look = frame?.look
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    if (look) document.documentElement.dataset.look = look
  }, [dark, look])
  return (
    <LentLook.Provider value={look}>
      <div className="am-embed">{frame && <AtlasMap frame={frame} emit={emit} />}</div>
    </LentLook.Provider>
  )
}
