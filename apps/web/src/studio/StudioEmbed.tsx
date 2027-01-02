import { useEffect, useRef, useState } from 'react'
import { studioPacket, readStudio, samplePhotos, type StudioPacket, type StudioState } from '@iesora/shared'
import Studio, { type SaveState } from './Studio'

declare global {
  interface Window {
    iesoraExamples?: string[]
  }
}
function parentOrigin() {
  try {
    return new URL(document.referrer).origin
  } catch {
    return undefined
  }
}
function send(message: object) {
  const data = JSON.stringify(message)
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(data)
  else if (window.parent !== window && parentOrigin()) window.parent.postMessage(data, parentOrigin()!)
}
/** Only the parent owns persistence. No account, contact, API credentials or storage access. */
export default function StudioEmbed() {
  const [reference, preview] = useState<string>()
  const [packet, present] = useState<StudioPacket>()
  const finish = useRef<((status: SaveState) => void) | undefined>(undefined)
  useEffect(() => {
    let accepted = false
    const receive = (message: Event) => {
      const e = message as MessageEvent
      if (!window.ReactNativeWebView && (e.source !== window.parent || e.origin !== parentOrigin())) return
      if (typeof e.data !== 'string' || e.data.length > 300000) return
      let data
      try {
        data = JSON.parse(e.data)
      } catch {
        return
      }
      if (!data || typeof data !== 'object') return
      if (
        accepted &&
        data.action === 'reference' &&
        typeof data.src === 'string' &&
        /^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(data.src)
      ) {
        preview(data.src)
        return
      }
      if (e.data.length > 62000) return
      if (data.action === 'start' && !accepted) {
        const result = studioPacket.safeParse(data.packet)
        if (!result.success || !readStudio(result.data.home, result.data.state)) return
        accepted = true
        present(result.data as StudioPacket)
        send({ action: 'mounted' })
      } else if (data.action === 'return' && accepted)
        window.dispatchEvent(new Event('iesora-request-close'))
      else if (data.action === 'stored' && ['saved', 'local', 'failed'].includes(data.status))
        finish.current?.(data.status)
    }
    document.addEventListener('message', receive)
    window.addEventListener('message', receive)
    const ready = () => {
      if (!accepted) send({ action: 'ready' })
    }
    ready()
    const timer = setInterval(ready, 600)
    return () => {
      document.removeEventListener('message', receive)
      window.removeEventListener('message', receive)
      clearInterval(timer)
      finish.current?.('failed')
    }
  }, [])
  if (!packet) return null
  function save(state: StudioState) {
    return new Promise<SaveState>((resolve) => {
      const timer = setTimeout(() => finish.current?.('failed'), 20000)
      finish.current = (status) => {
        clearTimeout(timer)
        finish.current = undefined
        resolve(status)
      }
      send({ action: 'save', state, homeId: packet!.home.id })
    })
  }
  const ref = packet.home.art
    ? (window.iesoraExamples?.[(packet.home.art - 1) % 20] ??
      (window.ReactNativeWebView && location.protocol === 'file:'
        ? undefined
        : samplePhotos(packet.home).find((p) => p.kind === 'room')?.small))
    : undefined
  return (
    <Studio
      packet={packet}
      onSave={save}
      onClose={() => send({ action: 'close' })}
      reference={reference ?? ref}
    />
  )
}
