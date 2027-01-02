import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  Armchair,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  CirclePause,
  CirclePlay,
  Expand,
  Heart,
  Loader,
  Minus,
  Orbit,
  Plus,
  Redo2,
  Ruler,
  Scan,
  Sun,
  Undo2,
  X,
} from 'lucide-react'
import {
  addPiece,
  clockJp,
  daylight,
  defaultCurtain,
  furnish,
  inRect,
  inspectBalcony,
  inspectPlan,
  inspectRoom,
  isLamp,
  limit,
  modes,
  occupiable,
  pick,
  rearrange,
  roomLabel,
  studioModel,
  sunriseSet,
  type Piece,
  type StudioPacket,
  type StudioState,
  type ViewMode,
} from '@iesora/shared'
import { makeEngine, type CameraAction, type Focus } from './engine'
import { Board } from './Board'
import {
  ItemsPanel,
  LightPanel,
  MeasurePanel,
  ScenePanel,
  type PanelProps,
  type Preset,
  type Tab,
} from './Panels'
import './studio.css'

export type SaveState = 'saved' | 'local' | 'failed'
type StudioProps = {
  packet: StudioPacket
  reference?: string
  onClose: () => void
  onSave: (state: StudioState) => Promise<SaveState>
}
const labelTabs = ['scene', 'items', 'light', 'measure'] as const
const roundTime = (h: number) => Math.round(limit(h, 0, 24) * 60) / 60
const tween = (t: number) => t * t * (3 - 2 * t)
async function readPhoto(file: File) {
  if (file.size > 14_000_000 || !/^image\/(webp|png|jpeg)$/.test(file.type)) throw Error('Unsupported')
  const url = await new Promise<string>((ok, fail) => {
    const reader = new FileReader()
    reader.onload = () => ok(String(reader.result))
    reader.onerror = fail
    reader.readAsDataURL(file)
  })
  {
    const img = new Image()
    img.src = url
    await img.decode()
    const ratio = Math.min(1, 512 / Math.max(img.naturalHeight, img.naturalWidth))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio))
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return {
      image: ctx.getImageData(0, 0, canvas.width, canvas.height),
      source: canvas.toDataURL('image/jpeg', 0.88),
    }
  }
}
export default function Studio({ packet, reference, onClose, onSave }: StudioProps) {
  const { home, lang, dark } = packet,
    l = pick(lang)
  const [s, show] = useState(packet.state),
    current = useRef(s)
  const [tab, choose] = useState<Tab>('scene'),
    [focused, setFocus] = useState<Focus>()
  const [expanded, expand] = useState(true),
    [large, full] = useState(false)
  const [saved, mark] = useState(packet.saved),
    [pending, wait] = useState(false)
  const [notice, say] = useState(''),
    [out, confirm] = useState(false)
  const [flat, fallback] = useState(false)
  const [paired, pair] = useState(false)
  const [own, rememberImage] = useState<{ source: string; hint: unknown }>()
  const [terrace, rememberTerrace] = useState<{ source: string; hint: unknown }>()
  const [running, play] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const canvas = useRef<HTMLCanvasElement>(null),
    labels = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const engine = useRef<ReturnType<typeof makeEngine>>(undefined)
  const frames = useRef(0)
  const paused = useRef<(() => void) | undefined>(undefined)
  const pauseFrame = useRef<(() => void) | undefined>(undefined)
  const history = useRef<StudioState[]>([]),
    next = useRef<StudioState[]>([])
  const last = useRef({ field: '', at: 0 })
  const drag = useRef<StudioState>(undefined)
  const dirty = useRef(false)
  const a = useMemo(() => studioModel(home, s.local), [home, s.local])
  const balconyPhoto = !!(terrace && s.local?.balcony === terrace.hint && s.room === a.rooms.length)
  const photo = balconyPhoto
    ? terrace?.source
    : s.local?.room
      ? own?.hint === s.local.room
        ? own?.source
        : undefined
      : reference
  const visibleMode = flat ? 'plan' : s.mode
  const alive = useRef(true)
  function message(value: string) {
    clearTimeout(timer.current)
    say(value)
    timer.current = setTimeout(() => say(''), 3100)
  }
  function stop() {
    cancelAnimationFrame(frames.current)
    frames.current = 0
    paused.current = undefined
    pauseFrame.current = undefined
    play(false)
  }
  function push(prior: StudioState, field?: string) {
    const now = Date.now()
    if (!field || last.current.field !== field || now - last.current.at > 550) {
      history.current = [...history.current.slice(-39), prior]
      next.current = []
    }
    last.current = { field: field ?? '', at: now }
    dirty.current = true
    mark(false)
  }
  function apply(v: StudioState) {
    current.current = v
    show(v)
  }
  function patch(delta: Partial<StudioState>, field?: string) {
    stop()
    if (Object.keys(delta).every((k) => ['mode', 'room', 'showSizes', 'showSockets'].includes(k))) {
      if (
        (delta.mode && delta.mode !== 'inside') ||
        (delta.room !== undefined && delta.room !== a.reference)
      )
        pair(false)
      apply({ ...current.current, ...delta })
      return
    }
    push(current.current, field)
    apply({ ...current.current, ...delta })
  }
  function undo(redo = false) {
    stop()
    const past = redo ? next : history,
      future = redo ? history : next
    const prior = past.current.pop()
    if (!prior) return
    future.current.push(current.current)
    last.current.field = ''
    apply(prior)
    setFocus(undefined)
    mark(false)
    dirty.current = true
  }
  function scrolled() {
    if (panel.current) panel.current.scrollTop = 0
  }
  function open(v: Tab) {
    scrolled()
    setFocus(undefined)
    choose(v)
    expand(true)
    full(false)
    if (v === 'measure') patch({ showSizes: true })
    else if (current.current.showSizes || current.current.showSockets)
      patch({ showSizes: false, showSockets: false })
  }
  function select(f?: Focus) {
    if (f?.what === 'room') {
      if (current.current.room !== f.id) patch({ room: f.id })
      setFocus(undefined)
      return
    }
    setFocus(f)
    if (f) {
      scrolled()
      choose(f.what === 'piece' ? 'items' : 'measure')
      if (f.what === 'wall') {
        const w = a.walls[f.id]
        const room = w && w.a !== s.room && w.b !== s.room ? w.a : s.room
        patch({ showSizes: true, room })
      }
      if (f.what === 'outlet') patch({ showSockets: true, room: a.outlets[f.id]?.room ?? s.room })
      expand(true)
      full(false)
    }
  }
  function move(v: Piece, final: boolean) {
    if (!drag.current) {
      stop()
      drag.current = current.current
    }
    const prior = drag.current
    const items = rearrange(a, prior.items, v)
    apply({ ...prior, items })
    setFocus({ what: 'piece', id: v.id })
    if (final) {
      push(prior)
      drag.current = undefined
      select({ what: 'piece', id: v.id })
    }
  }
  function edit(v: Piece, field?: string) {
    patch({ items: rearrange(a, current.current.items, v) }, field)
  }
  const add: PanelProps['add'] = (kind, size) => {
    if (s.items.length >= 64) {
      message(l('最多放 64 件物品', '64件まで', 'Up to 64 items'))
      return
    }
    const outlet = kind === 'strip' && focused?.what === 'outlet' ? a.outlets[focused.id] : undefined
    const v = addPiece(
      a,
      s.items,
      kind,
      outlet?.room ?? (s.mode === 'inside' ? s.room : undefined),
      size,
      outlet?.id,
    )
    const ref = a.rooms.find((r) => inRect(r, v))?.id
    patch({
      items: [...s.items, v],
      showSockets: kind === 'strip',
      showSizes: false,
      room: ref ?? s.room,
      mode: visibleMode === 'inside' ? 'orbit' : visibleMode,
    })
    select({ what: 'piece', id: v.id })
  }
  const remove = (id: number) => {
    patch({ items: s.items.filter((v) => v.id !== id) })
    setFocus(undefined)
  }
  const restore: PanelProps['restore'] = (mode) => {
    const model = mode === 'original' ? studioModel(home) : a
    patch({
      items: mode === 'empty' ? [] : furnish(model),
      ...(mode === 'original' ? { curtains: {}, local: undefined, room: 0 } : {}),
      mode: 'orbit',
    })
    setFocus(undefined)
    scrolled()
  }
  const importFile: PanelProps['importFile'] = async (file, kind) => {
    const plan = kind === 'plan'
    try {
      const { image, source } = await readPhoto(file)
      if (!alive.current) return
      if (kind === 'balcony') {
        const balcony = inspectBalcony(image)
        if (!balcony) throw Error('Insufficient')
        const local = { ...current.current.local, balcony }
        const model = studioModel(home, local)
        rememberTerrace({ source, hint: balcony })
        pair(true)
        patch({ local, mode: 'inside', room: model.rooms.length })
        message(
          l(
            '已更新阳台 · 栏杆和铺面为估算',
            'バルコニーの手すりと床を推定',
            'Balcony updated · Estimated finish and rail',
          ),
        )
        return
      }
      const hints = plan ? { plan: inspectPlan(image) } : { room: inspectRoom(image) }
      const local = { ...current.current.local, ...hints }
      const model = studioModel(home, local)
      if (plan ? !local.plan || model.source !== 'plan' : !local.room) throw Error('Insufficient')
      if (!plan) rememberImage({ source, hint: hints.room })
      pair(!plan)
      const untouched = JSON.stringify(current.current.items) === JSON.stringify(furnish(a))
      patch({
        local,
        mode: plan ? 'orbit' : 'inside',
        room: model.reference,
        ...(plan || untouched ? { items: furnish(model), curtains: {} } : {}),
      })
      message(
        plan
          ? l('已按图中隔断重排 · 可撤销', '図面に合わせて更新', 'Updated from plan · Undo available')
          : l(
              '已参考照片更新 · 位置为估算',
              '写真を反映。配置は推定です',
              'Photo applied · Approximate placement',
            ),
      )
    } catch {
      message(
        l(
          '图像不够清晰或格式不支持，已保留原方案',
          '判定できないため元の配置を維持しました',
          'Unclear or unsupported image. Layout unchanged.',
        ),
      )
    }
  }
  // Animate the actual state, so pausing, scrubbing, measuring or saving always uses the visible frame.
  function animate(duration: number, step: (t: number) => StudioState, playback = true) {
    stop()
    push(current.current)
    let now = performance.now()
    if (playback) play(true)
    pauseFrame.current = () => {
      cancelAnimationFrame(frames.current)
      const elapsed = performance.now() - now
      play(false)
      paused.current = () => {
        now = performance.now() - elapsed
        paused.current = undefined
        play(true)
        frames.current = requestAnimationFrame(tick)
      }
    }
    let lastDraw = 0
    const tick = (ts: number) => {
      const t = limit((ts - now) / duration, 0, 1)
      if (ts - lastDraw > 34 || t >= 1) {
        lastDraw = ts
        apply(step(t))
      }
      if (t < 1) frames.current = requestAnimationFrame(tick)
      else stop()
    }
    apply(step(0))
    frames.current = requestAnimationFrame(tick)
  }
  const draw: PanelProps['draw'] = (ids, v, animated) => {
    const start = current.current
    const at = (t: number) => {
      const curtains = { ...start.curtains }
      for (const id of ids) {
        const c = curtains[id] ?? defaultCurtain
        curtains[id] = { ...c, ...v, cover: c.cover + ((v.cover ?? c.cover) - c.cover) * tween(t) }
      }
      return { ...start, curtains }
    }
    if (animated && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      animate(800, at, false)
    else patch({ curtains: at(1).curtains }, 'curtains')
  }
  const preview = (kind: Preset, close = false) => {
    pair(false)
    const base = current.current,
      { rise, set } = sunriseSet(a, base.month)
    const rooms = a.rooms.filter(occupiable)
    const isDawn = kind === 'dawn'
    let room = rooms.find((r) => r.kind === (isDawn ? 'bed' : 'living')) ?? rooms[0] ?? a.rooms[0]!
    setFocus(undefined)
    if (kind === 'day') {
      const start = Math.max(0, rise - 0.33)
      animate(19500, (t) => ({
        ...base,
        hour: roundTime(start + (set + 0.5 - start) * t),
        weather: 'clear',
      }))
      return
    }
    if (kind === 'rain') {
      let items = base.items.slice()
      let lamp = items.find((v) => v.kind === 'lamp')
      if (!lamp) {
        if (items.length >= 64) {
          message(
            l('请先腾出一个台灯位置', '照明用のスペースを空けてください', 'Make room for a lamp first'),
          )
          return
        }
        lamp = addPiece(a, items, 'lamp')
        items = [...items, lamp]
      }
      const light = lamp
      room = a.rooms.find((r) => inRect(r, light)) ?? room
      patch({
        room: room.id,
        mode: 'inside',
        weather: 'rain',
        ceiling: false,
        hour: 20.5,
        showSizes: false,
        showSockets: false,
        items: items.map((v) => (isLamp(v.kind) ? { ...v, light: v.id === light.id } : v)),
      })
      return
    }
    const start = isDawn ? rise - 0.42 : set - 1.8,
      end = isDawn ? rise + 1.92 : set + 0.47
    const items = base.items.map((v) => (isLamp(v.kind) ? { ...v, light: false } : v))
    animate(11400, (t) => {
      const curtains = { ...base.curtains }
      for (const w of a.walls)
        if (w.a === room.id && w.opening?.kind === 'window') {
          const c = curtains[w.id] ?? defaultCurtain
          curtains[w.id] = { ...c, cover: !isDawn && close ? tween(limit((t - 0.56) * 3.4, 0, 1)) : 0 }
        }
      return {
        ...base,
        mode: 'inside',
        room: room.id,
        showSizes: false,
        showSockets: false,
        items,
        curtains,
        hour: roundTime(start + t * (end - start)),
        ceiling: false,
        weather: 'clear',
      }
    })
  }
  function togglePlay() {
    if (running) {
      pauseFrame.current?.()
      return
    }
    if (paused.current) {
      paused.current()
      return
    }
    const base = current.current
    const start = base.hour >= 22 ? 4 : base.hour
    animate(Math.max(4400, (22 - start) * 1200), (t) => ({
      ...base,
      hour: roundTime(start + (22 - start) * t),
    }))
  }
  const command = (action: CameraAction) => engine.current?.controls(action)
  const events = useRef({ select, move })
  events.current = { select, move }
  useEffect(() => {
    if (!canvas.current || !labels.current || flat) return
    const candidate = canvas.current
    let mounted = true
    const failed = () => {
      if (mounted) fallback(true)
    }
    try {
      const instance = makeEngine(candidate, labels.current, a, lang, dark, {
        select: (v) => events.current.select(v),
        move: (p, end) => events.current.move(p, end),
        failed,
      })
      engine.current = instance
      instance.update(current.current)
      return () => {
        mounted = false
        instance.dispose()
        engine.current = undefined
      }
    } catch {
      failed()
      return
    }
  }, [a, lang, dark, flat])
  useEffect(() => {
    engine.current?.update(s, focused)
  }, [s, focused])
  useEffect(() => {
    alive.current = true
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const before = document.activeElement as HTMLElement | null
    root.current?.focus()
    return () => {
      alive.current = false
      cancelAnimationFrame(frames.current)
      clearTimeout(timer.current)
      document.body.style.overflow = prev
      before?.focus?.({ preventScroll: true })
    }
  }, [])
  function exit() {
    stop()
    if (dirty.current && !saved) confirm(true)
    else onClose()
  }
  const closeRef = useRef(exit)
  closeRef.current = exit
  useEffect(() => {
    const request = () => closeRef.current()
    window.addEventListener('iesora-request-close', request)
    return () => window.removeEventListener('iesora-request-close', request)
  }, [])
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation()
      if (out) confirm(false)
      else if (paired) pair(false)
      else exit()
      return
    }
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
    if (e.key === 'Tab') {
      const nodes = Array.from(
        (out ? root.current?.querySelector('.st-ask') : root.current)?.querySelectorAll<HTMLElement>(
          'button,input,select,summary',
        ) ?? [],
      ).filter((el) => !el.matches(':disabled') && el.offsetParent !== null)
      if ((e.shiftKey && e.target === nodes[0]) || (!e.shiftKey && e.target === nodes.at(-1))) {
        e.preventDefault()
        ;(e.shiftKey ? nodes.at(-1) : nodes[0])?.focus()
      }
    }
    if (out) return
    const v = focused?.what === 'piece' ? s.items.find((v) => v.id === focused.id) : undefined
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
      e.preventDefault()
      undo(e.shiftKey)
    }
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
    const dz = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
    if (v) edit({ ...v, x: v.x + dx * 0.05, z: v.z + dz * 0.05 }, 'nudge')
    else
      command(
        dx
          ? dx > 0
            ? 'right'
            : 'left'
          : s.mode === 'inside'
            ? dz > 0
              ? 'back'
              : 'walk'
            : dz > 0
              ? 'out'
              : 'in',
      )
  }
  async function save(quit = false) {
    if (pending) return
    stop()
    wait(true)
    try {
      const snap = current.current
      const status = await onSave(snap)
      if (!alive.current) return
      if (status === 'failed') throw Error('Storage unavailable')
      const same = current.current === snap
      if (same) {
        dirty.current = false
        mark(true)
      }
      message(
        status === 'saved'
          ? l(
              '已保存到本机并收藏房源',
              'この端末に保存し、お気に入りに追加しました',
              'Saved on this device and added to favorites',
            )
          : l(
              '布置已保存在本机，未同步房源收藏',
              '配置を端末に保存。お気に入り未同期',
              'Layout saved locally. Favorite not synced.',
            ),
      )
      if (quit && same) onClose()
    } catch {
      message(
        l(
          '未能保存，请检查设备存储后重试',
          '保存できません。空き容量を確認してください',
          'Save failed. Check available storage.',
        ),
      )
    } finally {
      if (alive.current) {
        wait(false)
        confirm(false)
      }
    }
  }
  function compare() {
    if (paired) {
      pair(false)
      return
    }
    setFocus(undefined)
    patch({
      room: balconyPhoto ? a.rooms.length : a.reference,
      mode: 'inside',
      showSizes: false,
      showSockets: false,
    })
    pair(true)
    requestAnimationFrame(() => engine.current?.controls('reset'))
  }
  const panelProps: PanelProps = {
    a,
    s,
    lang,
    balconyPhoto,
    reference: photo,
    paired,
    compare,
    focus: focused,
    tab,
    open,
    select,
    patch,
    add,
    edit,
    remove,
    preview,
    draw,
    importFile,
    restore,
  }
  const Panel = { scene: ScenePanel, items: ItemsPanel, light: LightPanel, measure: MeasurePanel }[tab]
  const room = a.rooms[s.room] ?? a.rooms[0]!
  const lit =
    s.weather === 'clear'
      ? daylight(a, s.hour, s.month, s.curtains).filter(
          (p) => visibleMode !== 'inside' || p.room === room.id,
        )
      : []
  const light = lit.length > 0
  const wallLight = light && lit.every((p) => p.surface === 'wall')
  const closeTitle = l('返回房源', '物件へ戻る', 'Back to listing')
  const saveTitle = saved
    ? l('已保存', '保存済み', 'Saved')
    : packet.canFavorite
      ? l('保存并收藏', '保存・お気に入り', 'Save & favorite')
      : l('保存布置', '配置を保存', 'Save layout')
  const tabs = [
    l('场景', 'シーン', 'Scenes'),
    l('家具', '家具', 'Furnish'),
    l('光影', '照明', 'Light'),
    l('尺寸', '寸法', 'Sizes'),
  ]
  const switchMode = (mode: ViewMode) => {
    if (flat && mode !== 'plan') {
      message(
        l(
          '设备未开启 3D 图形，平面布置仍可用',
          '3Dは利用できません。平面配置は使用可能です',
          '3D unavailable. You can still use the plan.',
        ),
      )
      return
    }
    const piece = focused?.what === 'piece' ? s.items.find((v) => v.id === focused.id) : undefined
    const destination = mode === 'inside' && piece ? a.rooms.find((r) => inRect(r, piece)) : undefined
    if (s.mode !== mode) patch({ mode, ...(destination ? { room: destination.id } : {}) })
    if (!piece) setFocus(undefined)
    scrolled()
  }
  return (
    <div
      className="st-root"
      role="dialog"
      aria-modal="true"
      aria-label={l('房间怎么摆', '家具レイアウト', 'Room studio')}
      data-theme={dark ? 'dark' : 'light'}
      data-large={large}
      data-expanded={expanded}
      data-mode={visibleMode}
      ref={root}
      tabIndex={-1}
      onKeyDown={key}
    >
      <header className="st-top">
        <button type="button" onClick={exit} aria-label={closeTitle} className="st-back">
          <ArrowLeft size={20} />
        </button>
        <div className="st-heading">
          <strong>{home.title}</strong>
          <small>
            {home.sizeSqm} m²　·　
            {a.source === 'sample'
              ? l('模拟户型', '間取り例', 'Simulated plan')
              : a.source === 'plan'
                ? l('图纸推算', '図面から推定', 'Traced plan')
                : l('户型估算', '推定間取り', 'Estimated layout')}
          </small>
        </div>
        <div className="st-tools">
          <button
            type="button"
            className="st-icon"
            aria-label={l('撤销', '元に戻す', 'Undo')}
            disabled={!history.current.length}
            onClick={() => undo()}
          >
            <Undo2 size={18} />
          </button>
          <button
            type="button"
            className="st-icon"
            aria-label={l('重做', 'やり直す', 'Redo')}
            disabled={!next.current.length}
            onClick={() => undo(true)}
          >
            <Redo2 size={18} />
          </button>
        </div>
        <button type="button" className="st-primary" disabled={pending} onClick={() => save()}>
          {pending ? <Loader size={16} /> : saved ? <Check size={16} /> : <Heart size={16} />}
          <span>{saveTitle}</span>
        </button>
      </header>
      <div className="st-surface">
        <div className="st-scene">
          <div className="st-viewport" hidden={visibleMode === 'plan'}>
            <canvas
              ref={canvas}
              aria-label={l(
                '拖动旋转，双指缩放，点选家具',
                'ドラッグで回転、ピンチで拡大',
                'Drag to orbit, pinch to zoom',
              )}
            />
            <div className="st-pins" ref={labels} />
          </div>
          {visibleMode === 'plan' && (
            <Board a={a} state={s} lang={lang} dark={dark} move={move} select={select} focus={focused} />
          )}
          <div className="st-heads">
            <div className="st-switcher">
              {modes.map((mode, i) => {
                const Icon = [Box, Orbit, Scan][i]!
                return (
                  <button
                    type="button"
                    aria-pressed={visibleMode === mode}
                    key={mode}
                    onClick={() => switchMode(mode)}
                  >
                    <Icon size={16} />
                    <span>
                      {
                        [
                          l('全屋 3D', '全体 3D', '3D'),
                          l('室内 360°', '室内 360°', '360°'),
                          l('平面图', '間取り', 'Plan'),
                        ][i]
                      }
                    </span>
                  </button>
                )
              })}
            </div>
            <button
              className="st-full"
              type="button"
              aria-pressed={large}
              aria-label={l('展开视图', '全画面', 'Expand view')}
              onClick={() => full(!large)}
            >
              {large ? <X size={18} /> : <Expand size={17} />}
            </button>
          </div>
          {paired && photo && (
            <button
              type="button"
              className="st-compare"
              onClick={() => pair(false)}
              aria-label={l('收起对照', '比較を閉じる', 'Hide comparison')}
            >
              <img
                src={photo}
                alt={
                  balconyPhoto
                    ? l('阳台参考照片', 'バルコニー写真', 'Balcony reference')
                    : l('室内参考照片', '室内参考写真', 'Room reference')
                }
              />
              <span>{l('参考照片', '参考写真', 'Reference')}</span>
              <X size={16} />
            </button>
          )}
          {flat && (
            <div className="st-unavailable">
              {l(
                '3D 暂不可用，已切换到平面布置',
                '3D非対応のため平面図を表示',
                '3D unavailable · Plan mode',
              )}
            </div>
          )}
          {visibleMode !== 'plan' && (
            <div className="st-cam">
              <button type="button" aria-label={l('放大', '拡大', 'Zoom in')} onClick={() => command('in')}>
                <Plus size={17} />
              </button>
              <button
                type="button"
                aria-label={l('缩小', '縮小', 'Zoom out')}
                onClick={() => command('out')}
              >
                <Minus size={17} />
              </button>
              <button
                type="button"
                aria-label={l('视角复位', '視点を戻す', 'Reset view')}
                onClick={() => command('reset')}
              >
                <Scan size={17} />
              </button>
            </div>
          )}
          {visibleMode === 'inside' && (
            <div className="st-walk">
              <button aria-label={l('向左转', '左へ', 'Turn left')} onClick={() => command('left')}>
                <ChevronLeft size={15} />
              </button>
              <button aria-label={l('前进', '前進', 'Forward')} onClick={() => command('walk')}>
                <ArrowUp size={16} />
              </button>
              <select
                value={s.room}
                aria-label={l('切换房间', '部屋を切替', 'Change room')}
                onChange={(e) => patch({ room: +e.target.value })}
              >
                {a.rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {roomLabel(r, lang)}
                  </option>
                ))}
                {!!a.balcony && (
                  <option value={a.rooms.length}>{l('阳台', 'バルコニー', 'Balcony')}</option>
                )}
              </select>
              <button aria-label={l('后退', '後退', 'Backward')} onClick={() => command('back')}>
                <ArrowDown size={16} />
              </button>
              <button aria-label={l('向右转', '右へ', 'Turn right')} onClick={() => command('right')}>
                <ChevronRight size={15} />
              </button>
            </div>
          )}
          <div className="st-timeline">
            <button
              type="button"
              aria-label={running ? l('暂停', '一時停止', 'Pause') : l('播放', '再生', 'Play')}
              onClick={togglePlay}
            >
              {running ? <CirclePause size={26} /> : <CirclePlay size={26} />}
            </button>
            <div className="st-clock">
              <b>{clockJp(s.hour)}</b>
              <small>{s.month}/21 · JST</small>
            </div>
            <input
              type="range"
              min="0"
              max="1440"
              step={5}
              value={Math.round(s.hour * 60)}
              aria-valuetext={clockJp(s.hour)}
              aria-label={l('模拟时间', '時刻設定', 'Time')}
              onChange={(e) => patch({ hour: Number(e.target.value) / 60 }, 'hour')}
            />
            <span className="st-time-type" data-sun={light}>
              {s.weather === 'rain'
                ? l('雨天', '雨', 'Rain')
                : s.weather === 'cloud'
                  ? l('阴天', '曇り', 'Cloudy')
                  : a.balcony > 0 && s.room === a.rooms.length && visibleMode === 'inside'
                    ? l('阳台', '屋外', 'Outside')
                    : wallLight
                      ? l('照到墙面', '壁に直射', 'On wall')
                      : light
                        ? l('直射光', '直射', 'Direct')
                        : l('无直射', '直射なし', 'No sun')}
            </span>
          </div>
        </div>
        <aside className="st-side">
          <nav className="st-tabs" aria-label={l('布置工具', 'ツール', 'Room tools')}>
            {labelTabs.map((v, i) => {
              const Icon = [Box, Armchair, Sun, Ruler][i]!
              return (
                <button
                  key={v}
                  type="button"
                  aria-pressed={tab === v && expanded}
                  onClick={() => {
                    if (tab === v && matchMedia('(max-width: 820px)').matches) expand((b) => !b)
                    else open(v)
                  }}
                >
                  <Icon size={19} />
                  <span>{tabs[i]}</span>
                </button>
              )
            })}
          </nav>
          <div className="st-scrollpanel" ref={panel}>
            <Panel {...panelProps} />
          </div>
          <div className="st-disclaimer">
            {l(
              '参考尺寸与插座位置需看房确认',
              '寸法とコンセントは現地で要確認',
              'Confirm dimensions and outlets on site',
            )}
          </div>
        </aside>
      </div>
      {notice && (
        <output className="st-notice" aria-live="polite">
          {notice}
        </output>
      )}
      {out && (
        <div className="st-veil">
          <div className="st-ask" role="alertdialog">
            <h3>{l('保存这次布置吗？', '配置を保存しますか？', 'Save these changes?')}</h3>
            <button
              type="button"
              className="st-primary"
              disabled={pending}
              autoFocus
              onClick={() => save(true)}
            >
              {saveTitle}
            </button>
            <button type="button" className="st-outline" onClick={onClose}>
              {l('不保存，返回房源', '保存せずに戻る', 'Leave without saving')}
            </button>
            <button type="button" onClick={() => confirm(false)}>
              {l('继续布置', '編集を続ける', 'Keep editing')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
