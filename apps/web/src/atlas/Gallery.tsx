import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Images, X } from 'lucide-react'
import { homeGallery, pick, samplePhotos, stagedSample, type Lang, type Property } from '@iesora/shared'
import { useShell } from '../state'
import { siteAsset, SiteLink } from '../sitePaths'
import { atlasCopy } from './copy'

export type Slide = {
  src: string
  label: string
  plan: boolean
  sample: boolean
  kind?: string
  staged?: string
}
export function useSlides(p: Property, large = false): Slide[] {
  const { api, lang } = useShell()
  return useMemo(() => {
    const c = atlasCopy(lang),
      l = pick(lang)
    if (p.photos.length)
      return p.photos.map((x) => ({
        src: api.asset((!large && x.thumbnailUrl) || x.url),
        label: x.kind === 'floorplan' ? l('户型图', '間取り図', 'Floor plan') : l('照片', '写真', 'Photo'),
        plan: x.kind === 'floorplan',
        sample: false,
        staged: x.stagedUrl && api.asset(x.stagedUrl),
      }))
    const empty = stagedSample(p)
    const real = samplePhotos(p)
    const drawn: Slide[] = real.map((x) => ({
      src: siteAsset(large ? x.large : x.small),
      label: l('示例照片', 'サンプル写真', 'Sample photo'),
      plan: false,
      sample: true,
      kind: x.kind,
    }))
    const sketches = homeGallery(p).filter((x) => !real.length || x.kind === 'plan')
    for (const x of sketches)
      drawn.push({
        src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(x.svg),
        label: c[x.kind],
        plan: x.kind === 'plan',
        sample: true,
        kind: x.kind,
      })
    if (empty)
      drawn.push({
        src: siteAsset(empty.empty),
        staged: siteAsset(empty.staged),
        label: l('空房示意', '空室イメージ', 'Empty room sample'),
        plan: false,
        sample: true,
      })
    return drawn
  }, [p, api, lang, large])
}
/** The first picture, for cards and small lists. */
export function useCover(p: Property, large = false) {
  const slides = useSlides(p, large)
  const [failed, fail] = useState<string>()
  const first = slides[0]!
  const broken = failed === first.src
  return {
    ...first,
    src: broken
      ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(homeGallery(p)[0]!.svg)
      : first.src,
    onError: () => fail(first.src),
  }
}
/** On a wide screen: one large photo with four more beside it. On a phone: the swipeable one alone. */
export function PhotoWall({
  p,
  open,
  children,
}: {
  p: Property
  open?: (i: number) => void
  children?: ReactNode
}) {
  const { lang } = useShell()
  const l = pick(lang)
  const slides = useSlides(p, true)
  const more = slides.slice(1, 5)
  return (
    <div className={'wall n' + more.length}>
      <div className="featureimage">
        <Gallery p={p} large open={open} />
        {children}
      </div>
      {more.map((s, i) => (
        <button
          type="button"
          key={s.src}
          className="wall-more"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => open?.(i + 1)}
        >
          <img src={s.src} alt="" className={s.plan ? 'fit' : undefined} />
        </button>
      ))}
      {slides.length > 1 && open && (
        <button type="button" className="wall-all" onClick={() => open(0)}>
          <Images size={16} />
          {l(
            '全部 ' + slides.length + ' 张',
            '全' + slides.length + '枚',
            'All ' + slides.length + ' photos',
          )}
        </button>
      )}
    </div>
  )
}
/** Swipe, arrow keys or buttons. Images load only when they are about to be seen. */
export function Gallery({
  p,
  href,
  large,
  open,
}: {
  p: Property
  href?: string
  large?: boolean
  open?: (i: number) => void
}) {
  const { lang } = useShell()
  const l = pick(lang)
  const slides = useSlides(p, large)
  const [at, set] = useState(0)
  const [failed, fail] = useState<Record<string, boolean>>({})
  const [furnished, furnish] = useState(false)
  const track = useRef<HTMLDivElement>(null)
  useEffect(() => set(0), [p.id])
  const move = (i: number) => {
    const next = Math.max(0, Math.min(slides.length - 1, i)),
      el = track.current
    set(next)
    el?.scrollTo?.({ left: next * el.clientWidth, behavior: 'smooth' })
  }
  const spare = useMemo(() => homeGallery(p), [p])
  const now = slides[Math.min(at, slides.length - 1)]!
  return (
    <div
      className={'gal' + (large ? ' gal-large' : '')}
      role="group"
      aria-label={l('房源图片', '物件の画像', 'Home images') + ' · ' + p.title}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
        e.preventDefault()
        move(at + (e.key === 'ArrowRight' ? 1 : -1))
      }}
    >
      <div
        className="gal-track"
        ref={track}
        tabIndex={large ? 0 : undefined}
        onScroll={(e) => {
          const el = e.currentTarget
          if (el.clientWidth) set(Math.round(el.scrollLeft / el.clientWidth))
        }}
      >
        {slides.map((s, i) => {
          const near = Math.abs(i - at) < 2
          const src = failed[s.src]
            ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(spare[i % spare.length]!.svg)
            : furnished && s.staged
              ? s.staged
              : s.src
          const img = near ? (
            <img
              src={src}
              alt={p.title + ' · ' + s.label}
              loading={large ? 'eager' : 'lazy'}
              draggable={false}
              className={s.plan ? 'fit' : undefined}
              onError={() => fail((f) => ({ ...f, [s.src]: true }))}
            />
          ) : null
          return href ? (
            <SiteLink key={i} href={href} className="gal-slide" tabIndex={-1} aria-hidden={i !== at}>
              {img}
            </SiteLink>
          ) : (
            <button
              key={i}
              type="button"
              className="gal-slide"
              onClick={() => open?.(i)}
              tabIndex={i === at ? 0 : -1}
              aria-label={l('放大图片', '画像を拡大', 'Enlarge image') + ' ' + (i + 1)}
            >
              {img}
            </button>
          )
        })}
      </div>
      <span className="gal-kind">
        {furnished && now.staged ? aiLabel(lang) : now.label}
        {slides.length > 1 && ' ' + (at + 1) + '/' + slides.length}
      </span>
      {large && now.staged && <StageSwitch on={furnished} set={furnish} />}
      {slides.length > 1 && (
        <>
          <button
            type="button"
            className="gal-arrow prev"
            aria-label={l('上一张', '前の画像', 'Previous image')}
            disabled={!at}
            onClick={() => move(at - 1)}
          >
            <ChevronLeft />
          </button>
          <button
            type="button"
            className="gal-arrow next"
            aria-label={l('下一张', '次の画像', 'Next image')}
            disabled={at >= slides.length - 1}
            onClick={() => move(at + 1)}
          >
            <ChevronRight />
          </button>
          <span className="gal-dots" aria-hidden="true">
            {slides.slice(0, 8).map((_, i) => (
              <i key={i} className={i === at ? 'on' : ''} />
            ))}
          </span>
        </>
      )}
    </div>
  )
}

const aiLabel = (lang: Lang) =>
  pick(lang)('AI 图，家具不含在内', 'AI画像・家具は付きません', 'AI image, furniture not included')
/** The photo as taken, or the same room with furniture drawn in by AI. */
function StageSwitch({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  const { lang } = useShell()
  const l = pick(lang)
  return (
    <div className="gal-stage">
      <button type="button" aria-pressed={!on} onClick={() => set(false)}>
        {l('原图', '元の写真', 'Original')}
      </button>
      <button type="button" aria-pressed={on} onClick={() => set(true)}>
        {l('摆上家具', '家具を配置', 'Furnished')}
      </button>
    </div>
  )
}

/** Full-screen photos: swipe or arrow keys, Escape closes. */
export function PhotoViewer({ p, start, close }: { p: Property; start: number; close: () => void }) {
  const { lang } = useShell()
  const l = pick(lang)
  const slides = useSlides(p, true)
  const ref = useRef<HTMLDialogElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const [at, set] = useState(start)
  const [furnished, furnish] = useState(false)
  useEffect(() => {
    const d = ref.current!
    if (d.showModal) d.showModal()
    else d.setAttribute('open', '')
    const el = track.current
    if (el) el.scrollTo?.({ left: start * el.clientWidth, behavior: 'instant' })
    return () => d.close?.()
  }, [start])
  const move = (i: number) => {
    const el = track.current,
      next = Math.max(0, Math.min(slides.length - 1, i))
    set(next)
    el?.scrollTo?.({ left: next * el.clientWidth, behavior: 'smooth' })
  }
  return (
    <dialog
      ref={ref}
      className="viewer"
      aria-label={p.title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') move(at + 1)
        if (e.key === 'ArrowLeft') move(at - 1)
      }}
    >
      <header>
        <span>
          {furnished && slides[at]?.staged ? aiLabel(lang) : slides[at]?.label} {at + 1}/{slides.length}
        </span>
        <button type="button" onClick={close} aria-label={l('关闭', '閉じる', 'Close')}>
          <X />
        </button>
      </header>
      <div
        className="gal-track"
        ref={track}
        onScroll={(e) => {
          const el = e.currentTarget
          if (el.clientWidth) set(Math.round(el.scrollLeft / el.clientWidth))
        }}
      >
        {slides.map((s, i) => (
          <div className="gal-slide" key={i}>
            <img className="fit" src={(furnished && s.staged) || s.src} alt={p.title + ' · ' + s.label} />
          </div>
        ))}
      </div>
      {slides[at]?.staged && <StageSwitch on={furnished} set={furnish} />}
      <nav aria-label={l('图片', '画像', 'Images')}>
        {slides.map((s, i) => (
          <button
            type="button"
            key={i}
            aria-current={i === at}
            aria-label={s.label + ' ' + (i + 1)}
            onClick={() => move(i)}
          >
            <img src={s.src} alt="" />
          </button>
        ))}
      </nav>
    </dialog>
  )
}
