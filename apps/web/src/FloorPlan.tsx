import { useRef, useState, type PointerEvent } from 'react'
import { RotateCw, Trash2 } from 'lucide-react'
import {
  addFurniture,
  floorOf,
  furnitureKinds,
  furnitureName,
  furnitureSize,
  pick,
  roomJo,
  roomName,
  roomSqm,
  settle,
  spanOf,
  trouble,
  type Placed,
  type Property,
  type RoomKey,
} from '@iesora/shared'
import { useSlides } from './atlas/Gallery'
import { saveDevice, useDeviceStore } from './device'
import { useShell } from './state'

const none: Placed[] = []
/** Tap a room for its size and photos, or try out furniture at real scale. */
export function FloorPlan({ p }: { p: Property }) {
  const { lang } = useShell()
  const l = pick(lang)
  const floor = floorOf(p.layout, p.sizeSqm)
  const [room, choose] = useState<RoomKey>()
  const [at, hold] = useState<number>()
  const [ghost, drag] = useState<Placed>()
  const saved = useDeviceStore().rooms[p.id] ?? none
  const list = ghost && at !== undefined ? saved.map((x, i) => (i === at ? ghost : x)) : saved
  const board = useRef<HTMLDivElement>(null)
  const start = useRef<{ x: number; y: number; p: Placed }>(undefined)
  const slides = useSlides(p)
  const save = (next: Placed[]) => saveDevice((d) => ({ rooms: { ...d.rooms, [p.id]: next } }))
  const top = floor.balcony.h,
    tall = floor.depth + top
  const box = (r: { x: number; y: number; w: number; h: number }) => ({
    left: (r.x / floor.width) * 100 + '%',
    top: ((r.y + top) / tall) * 100 + '%',
    width: (r.w / floor.width) * 100 + '%',
    height: (r.h / tall) * 100 + '%',
  })
  const move = (e: PointerEvent) => {
    const from = start.current,
      size = board.current?.getBoundingClientRect()
    if (!from || !size?.width) return
    const scale = floor.width / size.width
    drag(
      settle(floor, {
        ...from.p,
        x: from.p.x + (e.clientX - from.x) * scale,
        y: from.p.y + (e.clientY - from.y) * scale,
      }),
    )
  }
  const drop = () => {
    if (ghost && at !== undefined) save(saved.map((x, i) => (i === at ? ghost : x)))
    start.current = undefined
    drag(undefined)
  }
  const nudge = (i: number, x: number, y: number) =>
    save(saved.map((q, n) => (n === i ? settle(floor, { ...q, x: q.x + x, y: q.y + y }) : q)))
  const held = at === undefined ? undefined : list[at]
  const issue = at !== undefined && held ? trouble(floor, list, at) : undefined
  const shown = [...floor.rooms, floor.balcony].filter((r) => r.key === room)
  const tagged = p.photos.flatMap((x, i) => (x.room === room && slides[i] ? [slides[i]!] : []))
  const pictures =
    room && !p.photos.length && ['main', 'bed', 'living'].includes(room)
      ? slides.filter((s) => s.kind === 'room')
      : tagged
  return (
    <section className="floor">
      <h2>{l('房间怎么摆', '間取りと家具', 'Rooms and furniture')}</h2>
      <p className="small muted">
        {l(
          '按户型和面积画的参考图，尺寸以现场为准。',
          '間取りと面積から描いた参考図です。寸法は現地で確認してください。',
          'Drawn from the layout and floor area. Measure on site before you buy.',
        )}
      </p>
      <div className="floor-grid">
        <div className="floor-board" ref={board} style={{ aspectRatio: floor.width + ' / ' + tall }}>
          {[floor.balcony, ...floor.rooms].map((r) => (
            <button
              type="button"
              key={r.id}
              className={'floor-room is-' + r.key}
              style={box(r)}
              aria-pressed={room === r.key}
              onClick={() => {
                choose(room === r.key ? undefined : r.key)
                hold(undefined)
              }}
            >
              <span>{roomName(r.key, lang)}</span>
              {['main', 'bed', 'living'].includes(r.key) && (
                <small>{l(roomJo(r) + ' 叠', roomJo(r) + '畳', roomSqm(r) + ' m²')}</small>
              )}
            </button>
          ))}
          {list.map((q, i) => {
            const [w, h] = spanOf(q)
            return (
              <button
                type="button"
                key={i}
                className={'floor-item is-' + q.kind}
                data-bad={!!trouble(floor, list, i)}
                aria-pressed={at === i}
                aria-label={furnitureName(q.kind, lang)}
                style={box({ x: q.x, y: q.y, w, h })}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture?.(e.pointerId)
                  hold(i)
                  start.current = { x: e.clientX, y: e.clientY, p: q }
                }}
                onPointerMove={move}
                onPointerUp={drop}
                onPointerCancel={drop}
                onFocus={() => hold(i)}
                onKeyDown={(e) => {
                  const step = {
                    ArrowLeft: [-0.1, 0],
                    ArrowRight: [0.1, 0],
                    ArrowUp: [0, -0.1],
                    ArrowDown: [0, 0.1],
                  }[e.key]
                  if (!step) return
                  e.preventDefault()
                  nudge(i, step[0]!, step[1]!)
                }}
              >
                <span>{furnitureName(q.kind, lang)}</span>
              </button>
            )
          })}
        </div>
        <div className="floor-side">
          {held && at !== undefined ? (
            <div className="floor-info" aria-live="polite">
              <b>{furnitureName(held.kind, lang)}</b>
              <span>{furnitureSize[held.kind].map((n) => Math.round(n * 100)).join(' × ')} cm</span>
              <p className={issue ? 'bad' : 'good'}>
                {issue === 'wall'
                  ? l('放不下，压到墙了', '壁にかかっています', 'Crosses a wall')
                  : issue === 'overlap'
                    ? l('和别的家具撞上了', '他の家具と重なっています', 'Overlaps another piece')
                    : l('放得下', '置けます', 'It fits')}
              </p>
              <div className="actions">
                <button
                  type="button"
                  className="soft"
                  onClick={() =>
                    save(saved.map((q, i) => (i === at ? settle(floor, { ...q, turned: !q.turned }) : q)))
                  }
                >
                  <RotateCw size={15} />
                  {l('转个方向', '回転', 'Turn')}
                </button>
                <button
                  type="button"
                  className="soft"
                  onClick={() => {
                    save(saved.filter((_, i) => i !== at))
                    hold(undefined)
                  }}
                >
                  <Trash2 size={15} />
                  {l('拿走', '取り除く', 'Remove')}
                </button>
              </div>
            </div>
          ) : room && shown.length ? (
            <div className="floor-info" aria-live="polite">
              <b>{roomName(room, lang)}</b>
              {shown.map((r) => (
                <span key={r.id}>
                  {l(
                    '约 ' + roomSqm(r) + ' m²（' + roomJo(r) + ' 叠）',
                    '約' + roomSqm(r) + '㎡（' + roomJo(r) + '畳）',
                    'About ' + roomSqm(r) + ' m² (' + roomJo(r) + ' tatami)',
                  )}
                  {' · ' + r.w.toFixed(1) + ' × ' + r.h.toFixed(1) + ' m'}
                </span>
              ))}
              {pictures.length ? (
                <div className="floor-photos">
                  {pictures.map((s) => (
                    <img key={s.src} src={s.src} alt={roomName(room, lang)} loading="lazy" />
                  ))}
                </div>
              ) : (
                <p className="muted small">
                  {l('这个房间还没有照片', 'この部屋の写真はまだありません', 'No photo of this room yet')}
                </p>
              )}
            </div>
          ) : (
            <p className="muted small">
              {l(
                '点房间看面积和照片。加家具后可以拖着摆。',
                '部屋をタップすると広さと写真、家具はドラッグで動かせます。',
                'Tap a room for its size and photos. Drag furniture to move it.',
              )}
            </p>
          )}
          <h3>{l('放一件试试', '家具を置く', 'Add furniture')}</h3>
          <div className="chips">
            {furnitureKinds.map((k) => (
              <button
                type="button"
                className="chip"
                key={k}
                disabled={saved.length >= 14}
                onClick={() => {
                  save([...saved, addFurniture(floor, saved, k)])
                  hold(saved.length)
                }}
              >
                {furnitureName(k, lang)}
              </button>
            ))}
          </div>
          {saved.length > 0 && (
            <button
              type="button"
              className="link"
              onClick={() => {
                save([])
                hold(undefined)
              }}
            >
              {l('全部清空', 'すべて消す', 'Clear all')}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
