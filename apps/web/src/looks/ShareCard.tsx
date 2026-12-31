import { useEffect, useRef, useState } from 'react'
import { Download, Share2 } from 'lucide-react'
import { pick, stopOf, sunText, yen, type Property } from '@iesora/shared'
import { useShell } from '../state'
import { useCover } from '../atlas/Gallery'
import { useLook } from './look'

const W = 1080,
  H = 1440
/** A picture that explains itself, for a chat with friends or parents. Drawn on this device. */
export function ShareCard({ p }: { p: Property }) {
  const { lang } = useShell()
  const l = pick(lang),
    look = useLook()
  const canvas = useRef<HTMLCanvasElement>(null)
  const cover = useCover(p)
  const [open, set] = useState(false)
  const title = l('做成一张图发给朋友', '画像にして送る', 'Make a picture to send')
  useEffect(() => {
    const c = canvas.current?.getContext('2d')
    if (!open || !c) return
    const css = getComputedStyle(document.documentElement)
    const v = (name: string) => css.getPropertyValue(name).trim()
    const image = new Image()
    let live = true
    const draw = (photo?: HTMLImageElement) => {
      if (!live) return
      c.fillStyle = v('--card')
      c.fillRect(0, 0, W, H)
      if (photo) {
        const k = Math.max(W / photo.width, 800 / photo.height)
        const w = photo.width * k,
          h = photo.height * k
        c.save()
        c.beginPath()
        c.rect(0, 0, W, 800)
        c.clip()
        c.drawImage(photo, (W - w) / 2, (800 - h) / 2, w, h)
        c.restore()
      }
      c.fillStyle = v('--card-ink')
      const face = v('--display')
      const line = (text: string, y: number, size: number) => {
        c.font = `900 ${size}px ${face}`
        while (size > 20 && c.measureText(text).width > W - 144) c.font = `900 ${--size}px ${face}`
        c.fillText(text, 72, y)
      }
      line(p.title, 930, 84)
      line(l('每月 ', '月額 ', 'Monthly ') + yen(p.monthly), 1050, 60)
      line(
        stopOf(p, lang) +
          ' ' +
          l('走 ' + p.walkMin + ' 分', '徒歩' + p.walkMin + '分', p.walkMin + ' min walk'),
        1140,
        48,
      )
      const sun = sunText(p.orientation, lang)
      if (sun) line(sun, 1218, 48)
      c.fillStyle = v('--card-pop')
      line('住晴 Iesora', 1360, 52)
      c.globalAlpha = 0.75
      c.fillStyle = v('--card-ink')
      c.font = '28px sans-serif'
      c.textAlign = 'right'
      c.fillText(l('示例房源', 'サンプル物件', 'Sample home'), W - 72, 1358)
      c.textAlign = 'left'
      c.globalAlpha = 1
    }
    image.onload = () => draw(image)
    image.onerror = () => draw()
    image.src = cover.src
    void document.fonts?.ready.then(() => image.complete && image.width && draw(image))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, look, cover.src, lang, p])
  const file = () =>
    new Promise<File>((ok, no) =>
      canvas.current!.toBlob(
        (b) => (b ? ok(new File([b], 'iesora.png', { type: 'image/png' })) : no(Error('image'))),
        'image/png',
      ),
    )
  const save = async () => {
    const url = URL.createObjectURL(await file())
    const a = document.createElement('a')
    a.href = url
    a.download = 'iesora.png'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 4000)
  }
  const send = async () => {
    const files = [await file()]
    if (navigator.canShare?.({ files })) await navigator.share({ files }).catch(() => {})
    else await save()
  }
  return (
    <details className="notes lk-share" onToggle={(e) => set(e.currentTarget.open)}>
      <summary>
        <b>{title}</b>
      </summary>
      {open && (
        <div>
          <canvas
            ref={canvas}
            width={W}
            height={H}
            role="img"
            aria-label={p.title + ' · ' + yen(p.monthly)}
          />
          <span>
            <button type="button" className="btn" onClick={() => void save()}>
              <Download size={17} />
              {l('存图片', '画像を保存', 'Save picture')}
            </button>
            {typeof navigator.share === 'function' && (
              <button type="button" className="soft" onClick={() => void send()}>
                <Share2 size={17} />
                {l('发出去', '送る', 'Send')}
              </button>
            )}
          </span>
        </div>
      )}
    </details>
  )
}
