import { lazy, Suspense, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUpRight, Box, ChevronRight, Ruler } from 'lucide-react'
import {
  createStudioPacket,
  mainReference,
  metres,
  pick,
  planDrawing,
  readStudio,
  roomLabel,
  studioKey,
  studioModel,
  type Apartment,
  type Property,
  type StartTime,
  type StudioPacket,
  type StudioState,
} from '@iesora/shared'
import { siteAsset } from './sitePaths'
import { useSlides } from './atlas/Gallery'
import { useShell } from './state'
import { useDark } from './theme'
import { saveRoom, useDeviceStore } from './device'
import './room-entry.css'
const Studio = lazy(() => import('./studio/Studio'))
export function useRoomEditor(p: Property, demo = false) {
  const { lang, user, toggleFavorite, favoriteIds } = useShell()
  const l = pick(lang),
    dark = useDark(),
    data = useDeviceStore(),
    key = studioKey(p.id, user?.id)
  const gallery = useSlides(p)
  const saved = data.studios?.[key]
  const prior = useMemo(() => readStudio(p, saved), [p, saved])
  const model = useMemo(() => studioModel(p, prior?.local), [p, prior])
  const canFavorite = demo || user?.role === 'student'
  const packet = (start?: StartTime) =>
    createStudioPacket(p, lang, dark, prior, data.rooms[p.id], canFavorite, start)
  const [working, set] = useState<StudioPacket | undefined>(() =>
    new URLSearchParams(location.search).get('studio') === '1' ? packet() : undefined,
  )
  function close() {
    set(undefined)
    const url = new URL(location.href)
    if (url.searchParams.has('studio')) {
      url.searchParams.delete('studio')
      history.replaceState(history.state, '', url)
    }
  }
  async function save(s: StudioState) {
    if (!saveRoom(key, s)) return 'failed' as const
    if (!canFavorite) return 'local' as const
    if (!favoriteIds.has(p.id) && !(await toggleFavorite(p))) return 'local' as const
    return 'saved' as const
  }
  const open = (hour?: number, month?: number) =>
    set(packet(hour == null || month == null ? undefined : { hour, month }))
  const refIndex = mainReference(p, model)
  const reference = p.photos.length
    ? gallery[refIndex]?.src
    : p.art
      ? siteAsset('/photos/room-' + String(((p.art - 1) % 20) + 1).padStart(2, '0') + '-s.webp')
      : undefined
  const portal =
    working && working.home.id === p.id
      ? createPortal(
          <Suspense
            fallback={
              <div className="rs-loading">
                <Box size={34} />
                {l('正在打开房间', '部屋を読み込み中', 'Opening room')}
                <button onClick={close}>{l('返回', '戻る', 'Back')}</button>
              </div>
            }
          >
            <Studio packet={working} reference={reference} onClose={close} onSave={save} />
          </Suspense>,
          document.body,
        )
      : null
  return { open, model, portal, saved: !!prior }
}

export function RoomEntry({ launch, saved }: { launch: () => void; saved: boolean }) {
  const l = pick(useShell().lang)
  return (
    <button type="button" className="rs-entry" onClick={launch}>
      <Box size={19} />
      <b>
        {saved
          ? l('继续我的布置', '配置を続ける', 'Resume layout')
          : l('3D 看房与布置', '3Dで内見・配置', '3D tour & furniture')}
      </b>
      <ChevronRight size={15} />
    </button>
  )
}
export function FloorPlan({
  p,
  model,
  open,
  photo,
}: {
  p: Property
  model: Apartment
  open: () => void
  photo: (i: number) => void
}) {
  const { lang } = useShell()
  const l = pick(lang),
    dark = useDark()
  const [selected, choose] = useState(0)
  const room = model.rooms[selected] ?? model.rooms[0]!
  const svg = useMemo(
    () => planDrawing(model, { lang, night: dark, selectedRoom: room.id }),
    [model, lang, dark, room.id],
  )
  return (
    <section className="rs">
      <h2>{l('房间怎么摆', '間取りと家具', 'Rooms and furniture')}</h2>
      <div className="rs-grid">
        <button
          className="rs-blueprint"
          type="button"
          onClick={open}
          aria-label={l('打开 3D 房间', '3Dの部屋を開く', 'Open in 3D')}
        >
          <img
            loading="lazy"
            src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)}
            alt={l('分户模拟平面图', '推定間取り図', 'Estimated floor plan')}
          />
          <ArrowUpRight size={20} />
        </button>
        <div className="rs-side">
          <div className="rs-choices">
            {model.rooms.map((r) => (
              <button
                key={r.id}
                type="button"
                className="chip"
                onClick={() => choose(r.id)}
                aria-pressed={room.id === r.id}
              >
                {roomLabel(r, lang)}
              </button>
            ))}
          </div>
          <h3>
            {roomLabel(room, lang)} · {(room.w * room.d).toFixed(1)} m²
          </h3>
          <p>
            <Ruler size={16} />
            {metres(room.w)} × {metres(room.d)} · {l('层高', '天井高', 'Height')} {metres(model.height)}
          </p>
          <small>
            {l(
              '按本套房源估算，尺寸与插座需现场确认。',
              '推定値です。寸法とコンセントは現地でご確認ください。',
              'Estimated. Check dimensions and outlets on site.',
            )}
          </small>
          {p.photos.map((v, i) =>
            v.room === (room.kind === 'wc' ? 'toilet' : room.kind) ? (
              <button type="button" key={v.fileKey} className="link" onClick={() => photo(i)}>
                {roomLabel(room, lang)} · {l('看照片', '写真を見る', 'View photo')} {i + 1}
              </button>
            ) : null,
          )}
          <button type="button" className="btn" onClick={open}>
            <Box size={18} />
            {l('进入 3D 布置', '3Dで家具を配置', 'Furnish in 3D')}
          </button>
        </div>
      </div>
    </section>
  )
}
