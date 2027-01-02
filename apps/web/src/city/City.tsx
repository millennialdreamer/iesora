import {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  ArrowRight,
  BedDouble,
  Bus,
  Check,
  ChevronDown,
  Compass as CompassIcon,
  Eye,
  Footprints,
  Globe2,
  Hammer,
  House as HouseIcon,
  Link2,
  LocateFixed,
  MapPin,
  Menu,
  Minus,
  Plus,
  Search,
  Sparkles,
  TrainFront,
  Trees,
  Volume1,
  Wallet,
  WashingMachine,
  X,
} from 'lucide-react'
import { languages, lineColor, pick, yen, type Lang } from '@iesora/shared'
import { useLook } from '../looks/look'
import { siteAsset, SiteLink } from '../sitePaths'
import { go, useShell } from '../state'
import { ThemeButton, useDark } from '../theme'
import { HomeList, Marks, dotOf, fitName, type Fit } from './List'
import { canDraw } from './canDraw'
import { include, placeLabel, tripsOf, verdicts, waysOf } from './detail'
import { cityInk, lineInk } from './ink'
import { foundIcon, groupFacets, Panel, people, type Group } from './Panels'
import type { Under } from './paper'
import { photosOf } from './photos'
import { litEdges, reach } from './reach'
import { lineSign, signUrl } from './signs'
import { Stage, Z12, type Aura, type Hit } from './Stage'
import {
  areaName,
  buildName,
  calmName,
  changesName,
  extraName,
  facetName,
  faceName,
  lineLabel,
  nearName,
  orderName,
  readSentence,
  say,
  search,
  shortYen,
  stopName,
  stopSpot,
  viewName,
  type Found,
  type Spot,
  type Trio,
} from './words'
import {
  bit,
  evaluate,
  facets,
  fromHash,
  hints,
  isSet,
  nothing,
  bargain,
  bestOf,
  ranked,
  toHash,
  without,
  type Facet,
  type Order,
  type Result,
  type Slack,
  type Want,
} from './want'
import { builds, faces, layouts, toPoint, toXY, world, type XY } from './world'

const groups: [Group, Trio, ReactNode][] = [
  ['place', ['位置', 'エリア', 'Area'], <MapPin key="p" />],
  ['trip', ['通勤', '通勤', 'Commute'], <TrainFront key="t" />],
  ['walk', ['车站步行', '駅徒歩', 'Station walk'], <Footprints key="w" />],
  ['money', ['预算', '予算', 'Budget'], <Wallet key="m" />],
  ['rooms', ['房型面积', '間取り', 'Rooms'], <BedDouble key="r" />],
  ['house', ['房子', '建物', 'Building'], <Hammer key="h" />],
  ['face', ['朝向', '向き', 'Facing'], <CompassIcon key="f" />],
  ['view', ['看得见', '眺め', 'View'], <Eye key="v" />],
  ['near', ['周边', '周辺', 'Nearby'], <Trees key="n" />],
  ['calm', ['安静', '静かさ', 'Quiet'], <Volume1 key="c" />],
  ['kit', ['设备', '設備', 'Features'], <WashingMachine key="k" />],
]
const examples: Trio[] = [
  ['到新宿30分钟直达 7万以内', '新宿まで30分 直通 7万円', '70k direct to Shinjuku 30 min'],
  ['看得见河 朝南', '川が見える 南向き', 'river view south facing'],
  ['世田谷区 钢筋混凝土 安静', '世田谷区 鉄筋コンクリート 静か', 'Setagaya concrete quiet'],
  ['可养猫 步行5分 9万以内', 'ペット可 徒歩5分 9万円', 'pets walk 5 min 90k'],
]
/** Where the map was left, so coming back from a home does not start over. */
let resting: { view: { cx: number; cy: number; scale: number }; picked?: number } | undefined
/** What a set condition says on its button. */
function brief(w: Want, g: Group, lang: Lang): string {
  const l = pick(lang),
    { stops, lines, areas } = world()
  const few = (list: string[]) =>
    list.slice(0, 2).join('·') + (list.length > 2 ? ' +' + (list.length - 2) : '')
  switch (g) {
    case 'place':
      return few([
        ...w.areas.map((n) =>
          areaName(
            areas.findIndex((a) => a.name === n),
            lang,
          ),
        ),
        ...w.lines.map((n) => lineLabel(lines.indexOf(n), lang)),
        ...w.stops.map((n) =>
          stopName(
            stops.findIndex((s) => s.ja === n),
            lang,
          ),
        ),
      ])
    case 'trip':
      return w.dests
        .map(
          (d) =>
            placeLabel(d, lang) +
            ' ' +
            d.max +
            l('分', '分', 'm') +
            (d.changes < 3 ? ' ' + say(changesName[d.changes], lang) : ''),
        )
        .join(' + ')
    case 'walk':
      return w.walk ? l('车站 ' + w.walk + ' 分', '駅' + w.walk + '分', w.walk + ' min walk') : ''
    case 'money':
      return w.budget && w.least
        ? shortYen(w.least, lang) + '–' + shortYen(w.budget, lang)
        : w.budget
          ? '≤ ' + shortYen(w.budget, lang)
          : w.least
            ? '≥ ' + shortYen(w.least, lang)
            : ''
    case 'rooms':
      return few([...w.layouts, ...(w.sqm ? [w.sqm + '㎡+'] : [])])
    case 'house':
      return few([
        ...w.builds.map((b) => say(buildName[b], lang)),
        ...(w.age ? [w.age + l(' 年内', '年以内', ' yr')] : []),
        ...(w.floor ? [w.floor + l(' 楼起', '階以上', 'F+')] : []),
      ])
    case 'face':
      return w.faces.length
        ? l('朝', '', '') + w.faces.map((f) => say(faceName[f], lang)).join('·') + l('', '向き', '')
        : ''
    case 'view':
      return w.views.length
        ? l('看', '', '') + few(w.views.map((v) => say(viewName[v], lang))) + l('', 'が見える', ' view')
        : ''
    case 'near':
      return few(w.near.map((n) => say(nearName[n], lang)))
    case 'calm':
      return few(w.calm.map((n) => say(calmName[n], lang)))
    case 'kit':
      return few(w.extras.map((n) => say(extraName[n], lang)))
  }
}
/** What to say about a suggestion: the step, not the reason. */
function hintText(h: ReturnType<typeof hints>[number], lang: Lang) {
  const l = pick(lang),
    v = h.value
  switch (h.facet) {
    case 'budget':
      return l('预算到 ', '予算 ', 'Budget ') + shortYen(Number(v), lang)
    case 'walk':
      return l('步行 ' + v + ' 分', '徒歩' + v + '分', v + ' min walk')
    case 'trip':
      return v === 'change'
        ? l('多换一次车', '乗換+1回', 'One more change')
        : l('通勤多 ' + v + ' 分', '通勤+' + v + '分', '+' + v + ' min trip')
    case 'age':
      return l('楼龄 ' + v + ' 年', '築' + v + '年', 'Up to ' + v + ' yr')
    case 'sqm':
      return v + '㎡+'
    case 'floor':
      return v + l(' 楼也行', '階もOK', 'F is fine')
    case 'build':
      return l('加上', '＋', 'Add ') + say(buildName[v as keyof typeof buildName], lang)
    case 'face':
      return l(
        '朝' + say(faceName[v as keyof typeof faceName], lang) + '也行',
        say(faceName[v as keyof typeof faceName], lang) + '向きも',
        'Add ' + say(faceName[v as keyof typeof faceName], lang),
      )
    case 'view':
      return l(
        '看' + say(viewName[v as keyof typeof viewName], lang) + '也行',
        say(viewName[v as keyof typeof viewName], lang) + 'も',
        'Add ' + say(viewName[v as keyof typeof viewName], lang),
      )
    case 'layout':
      return l('加上 ', '＋', 'Add ') + v
    case 'area':
      return (
        l('加上', '＋', 'Add ') +
        areaName(
          world().areas.findIndex((a) => a.name === v),
          lang,
        )
      )
    default:
      return l('不限', '', 'Any ') + say(facetName[h.facet], lang) + l('', '指定なし', '')
  }
}
/** Rolls a number to its new value so the eye catches that it changed. */
function Count({ value }: { value: number }) {
  const [shown, show] = useState(value),
    from = useRef(value)
  useEffect(() => {
    const a = from.current
    if (a === value) return
    const t0 = performance.now()
    let f = 0
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 420)),
        v = Math.round(a + (value - a) * (1 - (1 - k) ** 3))
      from.current = v
      show(v)
      if (k < 1) f = requestAnimationFrame(step)
    }
    f = requestAnimationFrame(step)
    // A hidden page draws no frames, and the number must still be right.
    const late = setTimeout(() => {
      // A delayed frame must never overwrite the final value after the fallback has fired.
      cancelAnimationFrame(f)
      from.current = value
      show(value)
    }, 600)
    return () => {
      cancelAnimationFrame(f)
      clearTimeout(late)
    }
  }, [value])
  return <>{shown.toLocaleString('en-US')}</>
}
function useWide() {
  const [wide, set] = useState(() => window.matchMedia?.('(min-width: 821px)').matches ?? true)
  useEffect(() => {
    const q = window.matchMedia?.('(min-width: 821px)')
    if (!q?.addEventListener) return
    const f = () => set(q.matches)
    q.addEventListener('change', f)
    return () => q.removeEventListener('change', f)
  }, [])
  return wide
}

export default function City() {
  const { lang, changeLang } = useShell()
  const l = pick(lang)
  const look = useLook(),
    dark = useDark(),
    wide = useWide()
  const [want, put] = useState<Want>(() => fromHash(location.hash))
  const [group, open] = useState<Group>()
  const [picked, choose] = useState<number>()
  /** The home under the pointer. Its card waits a moment before it goes, so the pointer can reach it. */
  const [over, hover] = useState<number>()
  const leaving = useRef(0)
  const point = useCallback((id: number | undefined) => {
    clearTimeout(leaving.current)
    leaving.current = window.setTimeout(() => hover(id), id === undefined ? 220 : 60)
  }, [])
  const [order, sort] = useState<Order>('best')
  const [pop, setPop] = useState<{ hit: Hit; at: XY }>()
  const [menu, showMenu] = useState(false)
  const [copied, copy] = useState(false)
  const host = useRef<HTMLDivElement>(null),
    root = useRef<HTMLDivElement>(null),
    stage = useRef<Stage>(undefined)
  /** Where the next change of light should start, and whether a line should be drawn out again. */
  const cause = useRef<{ from?: XY; live?: boolean }>({})
  const result = useMemo(() => evaluate(want), [want])
  const active = facets.some((f) => isSet(want, f))
  const slowWant = useDeferredValue(want)
  const slow = useMemo(() => {
    const r = evaluate(slowWant)
    return { r, want: slowWant, hints: hints(slowWant, r) }
  }, [slowWant])
  const list = useMemo(() => {
    const all = ranked(slow.want, slow.r, order)
    // When nothing comes near, the closest of the rest are better than an empty strip.
    return all.length ? all : ranked(slow.want, slow.r, order, 0).slice(0, 60)
  }, [slow, order])
  /** Which colour is listed in full. */
  const [fit, turnFit] = useState<Fit>()
  const rows = useMemo(
    () => (fit === undefined ? undefined : ranked(slow.want, slow.r, order, fit)),
    [slow, order, fit],
  )
  /** The home the last change led to. */
  const [found, find] = useState<number>()
  /** Set when the next change should leave the map where it is. */
  const settle = useRef<{ want?: Want; busy: boolean; keep?: number }>({ busy: false })
  const under = useRef<HTMLDivElement>(null)
  const latest = useRef({ want, result, group })
  latest.current = { want, result, group }
  const enter = useCallback((id: number) => {
    const { view } = stage.current!
    resting = { view: { ...view }, picked: id }
    go('/unit?id=' + id + toHash(latest.current.want))
    history.replaceState({ map: true }, '')
  }, [])

  const set = useCallback((w: Want, from?: XY, live?: boolean) => {
    cause.current = { from, live }
    stage.current?.setGhosts([])
    put(w)
  }, [])
  const addDest = useCallback(
    (s: Spot) => {
      const w = latest.current.want,
        name = s.name[1]
      if (w.dests.some((d) => d.name === name)) return
      const dest = {
        name,
        lat: s.lat,
        lng: s.lng,
        max: w.dests[0]?.max ?? 30,
        changes: w.dests[0]?.changes ?? (1 as const),
      }
      set({ ...w, dests: [...w.dests, dest].slice(-3) }, toXY(s.lat, s.lng))
      setPop(undefined)
    },
    [set],
  )
  const peek = useCallback((w: Want | undefined) => {
    const { result } = latest.current
    if (!w) return stage.current?.setGhosts([])
    const r = evaluate(w),
      ids: number[] = []
    r.state.forEach((s, i) => s === 2 && (result.state[i] !== 2 || result.lit > 6000) && ids.push(i))
    stage.current?.setGhosts(
      ids.length > 1500 ? ids.filter((_, i) => i % Math.ceil(ids.length / 1500) === 0) : ids,
    )
  }, [])
  const heldBack = (fs: Facet[]) => {
    const mask = fs.reduce((a, f) => a | bit(f), 0),
      ids: number[] = []
    result.fails.forEach((x, i) => x && !(x & ~mask) && ids.push(i))
    stage.current?.setGhosts(ids.slice(0, 1500))
  }

  // The link always holds the search, and Back undoes the last change.
  useEffect(() => {
    const t = setTimeout(() => {
      const hash = toHash(want)
      if (hash === location.hash || toHash(fromHash(location.hash)) === hash) return
      history.pushState(history.state, '', location.pathname + location.search + hash)
    }, 450)
    return () => clearTimeout(t)
  }, [want])
  useEffect(() => {
    const back = () => {
      cause.current = {}
      put(fromHash(location.hash))
    }
    window.addEventListener('popstate', back)
    window.addEventListener('hashchange', back)
    return () => {
      window.removeEventListener('popstate', back)
      window.removeEventListener('hashchange', back)
    }
  }, [])

  // Taps on the map change the conditions, just as the panels do.
  const onHit = useRef<(hit: Hit, at: XY, spot: boolean) => void>(undefined)
  onHit.current = (hit, _at, spot) => {
    const { want: w, group: g } = latest.current,
      { areas, lines, stops } = world(),
      at: XY = [hit.x, hit.y]
    if (menu) showMenu(false)
    if (hit.kind === 'home' && !spot) {
      setPop(undefined)
      choose(hit.id)
      return
    }
    choose(undefined)
    if (!spot && g === 'place') {
      if (hit.kind === 'area') {
        const { name } = areas[hit.id]!
        set(
          { ...w, areas: w.areas.includes(name) ? w.areas.filter((x) => x !== name) : [...w.areas, name] },
          at,
        )
        return
      }
      if (hit.kind === 'line') {
        const name = lines[hit.line]!
        set(
          { ...w, lines: w.lines.includes(name) ? w.lines.filter((x) => x !== name) : [...w.lines, name] },
          at,
        )
        return
      }
    }
    if (!spot && g === 'trip' && hit.kind === 'stop' && w.dests.length < 3) return addDest(stopSpot(hit.id))
    if (!spot && pop) return setPop(undefined)
    if (!spot && hit.kind === 'area' && g) return open(undefined)
    void stops
    setPop({ hit, at: hit.kind === 'stop' ? [stops[hit.id]!.x, stops[hit.id]!.y] : at })
  }
  // Before the pins inside it look for their place.
  useLayoutEffect(() => {
    const s = new Stage(host.current!, {
      tap: (hit, at) => onHit.current?.(hit, at, false),
      spot: (hit, at) => onHit.current?.(hit, at, true),
      enter,
      hover: (hit) => {
        s.setHot(hit?.kind === 'home' ? hit.id : undefined)
        point(hit?.kind === 'home' ? hit.id : undefined)
        s.setHotArea(latest.current.group === 'place' && hit?.kind === 'area' ? hit.id : undefined)
      },
      move: () => {
        if (stage.current?.dragging) hover(undefined)
      },
    })
    stage.current = s
    const [w] = s.size
    const [cx, cy] = toXY(35.686, 139.735)
    s.go(resting?.view ?? { cx, cy, scale: Z12 * (w > 1100 ? 1.12 : w > 700 ? 1 : 0.8) }, 0)
    // The card needs the map to stand on, so it comes back after it.
    if (resting?.picked !== undefined) choose(resting.picked)
    if (resting) settle.current.want = latest.current.want
    resting = undefined
    return () => {
      s.destroy()
      stage.current = undefined
    }
  }, [enter, point])
  const ink = useMemo(() => cityInk(look, dark), [look, dark])
  useEffect(() => {
    const s = stage.current!
    s.colours = world().lines.map((n) => lineInk(lineColor(n), ink.night))
    s.setInk(ink)
  }, [ink])
  const paper = useRef<Under>(undefined)
  const asked = useRef({ ink, lang })
  asked.current = { ink, lang }
  // The printed streets come in over the plain ground. Where they cannot, the plain ground stays.
  useEffect(() => {
    let gone = false
    if (!canDraw()) return
    void import('./paper')
      .then(({ Under }) => {
        if (gone || !under.current) return
        const sheet = new Under(under.current, asked.current.ink, asked.current.lang, () => {
          if (gone) return
          paper.current = sheet
          sheet.look(asked.current.ink, asked.current.lang)
          stage.current?.setUnder(sheet)
          under.current?.setAttribute('data-on', '')
        })
        close = () => sheet.remove()
        if (gone) close()
      })
      .catch(() => {})
    let close = () => {}
    return () => {
      gone = true
      stage.current?.setUnder(undefined)
      paper.current = undefined
      close()
    }
  }, [])
  useEffect(() => paper.current?.look(ink, lang), [ink, lang])
  /** What each district has to offer: how many fit, and what they cost in the middle. */
  const notes = useMemo(() => {
    const { homes, areas } = world(),
      rents: number[][] = areas.map(() => [])
    homes.forEach((h) => slow.r.state[h.id] === 2 && rents[h.area]!.push(h.monthly))
    return rents.map((x) => ({ n: x.length, mid: x.sort((a, b) => a - b)[x.length >> 1] ?? 0 }))
  }, [slow])
  useEffect(() => {
    const { homes } = world()
    stage.current!.setText({
      note: (i) => {
        const { n, mid } = notes[i]!
        return !n
          ? pick(lang)('没有', 'なし', 'None')
          : active
            ? n + pick(lang)('套 · ', '件・', ' · ') + shortYen(mid, lang)
            : pick(lang)('约 ', '約', '~') + shortYen(mid, lang)
      },
      price: (i) => shortYen(homes[i]!.monthly, lang),
      area: (i) => areaName(i, lang),
      stop: (i) => stopName(i, lang),
      fuji: say(viewName.fuji, lang),
    })
  }, [lang, notes, active])
  // The map gives way to whatever covers it.
  useLayoutEffect(() => {
    const box = root.current!
    const measure = () => {
      const now = stage.current
      if (!now) return
      const all = box.getBoundingClientRect()
      const top = box.querySelector('.cy-bar')?.getBoundingClientRect(),
        foot = box.querySelector('.cy-foot')?.getBoundingClientRect(),
        panel = box.querySelector(wide ? '.cy-panel' : '.cy-sheet')?.getBoundingClientRect(),
        rows = box.querySelector('.cy-list')?.getBoundingClientRect()
      box.style.setProperty('--low', (foot?.height ? all.bottom - foot.top : 0) + 'px')
      const low = [foot, wide ? undefined : panel, wide ? undefined : rows].filter((r) => r && r.height)
      now.pad = {
        top: top ? top.bottom - all.top : 0,
        bottom: Math.max(0, ...low.map((r) => all.bottom - r!.top)),
        // A panel in the way leaves the wider side of the map free.
        left:
          wide && panel && panel.left + panel.right <= all.left + all.right ? panel.right - all.left : 0,
        right: !wide
          ? 0
          : rows
            ? all.right - rows.left
            : panel && panel.left + panel.right > all.left + all.right
              ? all.right - panel.left
              : 0,
      }
    }
    measure()
    const t = setTimeout(() => {
      measure()
      stage.current?.closeGap()
    }, 320)
    window.addEventListener('resize', measure)
    return () => {
      clearTimeout(t)
      window.removeEventListener('resize', measure)
    }
  }, [wide, group, active, lang, want.dests.length, fit])

  const before = useRef<Want>(undefined)
  useEffect(() => {
    const s = stage.current!,
      old = before.current,
      { from, live } = cause.current
    before.current = want
    cause.current = {}
    const { areas, lines, homes } = world()
    const same = JSON.stringify(old?.dests) === JSON.stringify(want.dests)
    const wave = !same && !live && want.dests.length > 0
    // With several places to reach, a home comes on when the slower of the two waves arrives.
    const far = wave
      ? Float32Array.from(homes, (_, i) =>
          Math.max(...result.trips.map((t) => (isFinite(t[i]!) ? t[i]! : 90))),
        )
      : undefined
    const max = Math.max(30, ...want.dests.map((d) => d.max))
    s.setResult(result, {
      from: from ?? (old ? undefined : toXY(35.6812, 139.7671)),
      trips: far,
      max,
      filtering: active,
    })
    s.setTrips(
      want.dests.flatMap((d, dest) => litEdges(reach(d), d.max, d.changes).map((e) => ({ ...e, dest }))),
      max,
      wave,
    )
    s.setLines(want.lines.map((n) => lines.indexOf(n)))
    let counts: Int32Array | undefined
    if (active) {
      counts = new Int32Array(areas.length)
      const r = want.areas.length ? evaluate(without(want, 'area')) : result
      homes.forEach((h) => r.state[h.id] === 2 && counts![h.area]!++)
    }
    const chosen = want.areas.map((n) => areas.findIndex((a) => a.name === n))
    s.setAreas(chosen, counts)
    const aura = new Set<Aura>([
      ...want.views,
      ...want.near.filter((n) => n !== 'store' && n !== 'market'),
      ...want.calm,
    ] as Aura[])
    s.setAura([...aura])
    if (live) settle.current.want = want
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want, result])
  useEffect(() => {
    const shown = fit && rows?.length ? rows : list
    stage.current?.setOrder(shown.slice(0, active ? 260 : 900))
  }, [list, rows, fit, active])
  useEffect(() => {
    const s = stage.current!
    if (picked === undefined) return s.setPicked(undefined, [])
    const h = world().homes[picked]!,
      ways = waysOf(want, result, h)
    s.setPicked(picked, ways)
  }, [picked, want, result])
  /** From the list the map travels to the home. On the map it stays put, so a second tap finds the same home. */
  const visitHome = (id: number) => {
    choose(id)
    setPop(undefined)
    const h = world().homes[id]!
    const pts = waysOf(latest.current.want, latest.current.result, h).flatMap((w): XY[] => [
      ...w.stops.map((p): XY => [p.x, p.y]),
      ...(w.to ? [w.to] : []),
    ])
    stage.current?.fit([[h.x, h.y - 60], [h.x, h.y], ...pts], 900, Z12 * 2 ** 2.4)
  }
  // Every change of the conditions leads to the best home there is now, or to the one that comes closest.
  const busy = !wide && !!group
  useEffect(() => {
    const s = settle.current
    if (!active) {
      if (s.want && s.want !== want) choose(undefined)
      s.want = want
      find(undefined)
      return
    }
    // On a phone the panel hides the map, so the trip is made again once it closes.
    if (s.want === want && (busy || !s.busy)) return
    const t = setTimeout(() => {
      s.want = want
      s.busy = busy
      const id = s.keep ?? bestOf(want, result)
      s.keep = undefined
      if (id === undefined) return
      find(id)
      hover(undefined)
      visitHome(id)
    }, 420)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want, result, active, busy])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPop(undefined)
        open(undefined)
        choose(undefined)
        turnFit(undefined)
        showMenu(false)
      }
      if (e.target instanceof HTMLInputElement) return
      if (e.key === '/') {
        e.preventDefault()
        root.current?.querySelector<HTMLInputElement>('.cy-search input')?.focus()
      }
      if (e.key === '+' || e.key === '=') stage.current?.zoom(1.6)
      if (e.key === '-') stage.current?.zoom(1 / 1.6)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  const showGroup = (g: Group | undefined) => {
    open(g)
    setPop(undefined)
    if (g && fit !== undefined) turnFit(undefined)
  }
  const choosePlace = (f: Found) => {
    const { areas, lines, stops } = world()
    if (f.kind === 'ask') set(f.next)
    if (f.kind === 'area') set({ ...want, areas: [...new Set([...want.areas, areas[f.id]!.name])] })
    if (f.kind === 'line') set({ ...want, lines: [...new Set([...want.lines, lines[f.id]!])] })
    if (f.kind === 'stop') {
      const s = stops[f.id]!
      stage.current?.go({ cx: s.x, cy: s.y, scale: Z12 * 3 })
      setPop({ hit: { kind: 'stop', id: f.id, x: s.x, y: s.y }, at: [s.x, s.y] })
    }
    if (f.kind === 'spot') addDest(f.spot)
  }
  const fitLit = () => {
    const pts: XY[] = []
    world().homes.forEach((h) => result.state[h.id] === 2 && pts.push([h.x, h.y]))
    stage.current?.fit(pts)
  }
  const shown = busy || (!wide && fit !== undefined) ? undefined : (over ?? picked)
  const counts = { 2: result.lit, 1: result.near, 0: result.state.length - result.lit - result.near }
  const groupName = (g: Group) => say(groups.find((x) => x[0] === g)![1], lang)
  const panel = group && (
    <Panel
      key={group}
      group={group}
      title={groupName(group)}
      want={want}
      lang={lang}
      set={set}
      peek={peek}
      addDest={addDest}
      close={() => showGroup(undefined)}
    />
  )
  return (
    <div
      className="cy"
      ref={root}
      data-night={ink.night ? '' : undefined}
      data-active={active ? '' : undefined}
      data-list={fit === undefined ? undefined : ''}
    >
      <div className="cy-paper" ref={under} aria-hidden="true" />
      <div
        className="cy-map"
        ref={host}
        role="application"
        aria-label={l('东京房源地图', '東京の部屋マップ', 'Map of Tokyo homes')}
      >
        {want.dests.map((_, i) => (
          <DestPin
            key={i}
            stage={stage}
            i={i}
            want={want}
            lang={lang}
            set={set}
            open={() => showGroup('trip')}
          />
        ))}
        {shown !== undefined && (
          <Peek
            key={shown}
            stage={stage}
            id={shown}
            held={shown === picked}
            found={shown === found}
            want={want}
            r={result}
            lang={lang}
            set={(w, from) => {
              settle.current.keep = shown
              set(w, from)
            }}
            enter={enter}
            stay={() => clearTimeout(leaving.current)}
            leave={() => point(undefined)}
            close={() => {
              choose(undefined)
              hover(undefined)
            }}
          />
        )}
        {pop && (
          <Pop
            stage={stage}
            pop={pop}
            want={want}
            lang={lang}
            set={set}
            addDest={addDest}
            close={() => setPop(undefined)}
          />
        )}
      </div>
      <div className="cy-top">
        <div className="cy-row">
          <SiteLink className="cy-brand" href="/" aria-label="住晴 Iesora">
            <img src={siteAsset('/icon.svg')} alt="" />
            <b>住晴</b>
          </SiteLink>
          <Omni want={want} lang={lang} choose={choosePlace} />
          <div className="cy-tools">
            <label className="cy-lang">
              <Globe2 size={18} />
              <select
                value={lang}
                aria-label={l('语言', '言語', 'Language')}
                onChange={(e) => changeLang(e.target.value as Lang)}
              >
                {Object.entries(languages).map(([v, n]) => (
                  <option value={v} key={v}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <ThemeButton />
            <div className="cy-more">
              <button
                type="button"
                className="at-theme"
                aria-expanded={menu}
                aria-label={l('更多', 'メニュー', 'More')}
                onClick={() => showMenu(!menu)}
              >
                <Menu size={18} />
              </button>
              {menu && (
                <nav>
                  <SiteLink href="/rent">{l('按学校找房', '学校から探す', 'Search by school')}</SiteLink>
                  <SiteLink href="/home">{l('认识住晴', '住晴について', 'About Iesora')}</SiteLink>
                  <SiteLink href="/guide/initial-costs">
                    {l('入住费用指南', '初期費用ガイド', 'Move-in cost guide')}
                  </SiteLink>
                  <SiteLink href="/me/favorites">{l('收藏', '保存した部屋', 'Saved homes')}</SiteLink>
                  <SiteLink href="/me">{l('我的', 'マイページ', 'My page')}</SiteLink>
                </nav>
              )}
            </div>
          </div>
        </div>
        <div className="cy-bar" role="toolbar" aria-label={l('条件', '条件', 'Conditions')}>
          {groups.map(([g, name, icon]) => {
            const text = brief(want, g, lang),
              own = groupFacets[g].filter((f) => isSet(want, f)),
              held = own.reduce((a, f) => a + (result.blocked[f] ?? 0), 0)
            return (
              <div
                className="cy-chip"
                key={g}
                data-on={text ? '' : undefined}
                data-open={group === g ? '' : undefined}
              >
                <button
                  type="button"
                  aria-expanded={group === g}
                  onClick={(e) => {
                    showGroup(group === g ? undefined : g)
                    stage.current?.setGhosts([])
                    const chip = e.currentTarget.parentElement!,
                      bar = chip.parentElement!
                    bar.scrollTo?.({
                      left: chip.offsetLeft - (bar.clientWidth - chip.offsetWidth) / 2,
                      behavior: 'smooth',
                    })
                  }}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && own.length && heldBack(own)}
                  onPointerLeave={() => stage.current?.setGhosts([])}
                  title={
                    own.length && held
                      ? l(
                          '放开它，还能亮 ' + held + ' 套',
                          '外すと +' + held + ' 件',
                          'Dropping it lights ' + held + ' more',
                        )
                      : undefined
                  }
                >
                  {icon}
                  <span>{text || say(name, lang)}</span>
                  {!text && <ChevronDown size={14} />}
                </button>
                {own.length > 0 && (
                  <button
                    type="button"
                    className="cy-off"
                    aria-label={l('去掉', '外す', 'Remove') + ' ' + say(name, lang)}
                    onClick={() => set(own.reduce(without, want))}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            )
          })}
          {active && (
            <button
              type="button"
              className="cy-reset"
              onClick={() => set({ ...nothing, slack: want.slack })}
            >
              {l('全部清除', 'すべてクリア', 'Clear all')}
            </button>
          )}
        </div>
        {wide && panel && (
          <div
            className="cy-drop"
            style={{ '--n': groups.findIndex((g) => g[0] === group) } as React.CSSProperties}
          >
            {panel}
          </div>
        )}
      </div>
      <div className="cy-zoom">
        <button
          type="button"
          aria-label={l('放大', '拡大', 'Zoom in')}
          onClick={() => stage.current?.zoom(1.8)}
        >
          <Plus size={18} />
        </button>
        <button
          type="button"
          aria-label={l('缩小', '縮小', 'Zoom out')}
          onClick={() => stage.current?.zoom(1 / 1.8)}
        >
          <Minus size={18} />
        </button>
        <button
          type="button"
          aria-label={l('看全部亮着的', '点灯中をすべて表示', 'Show all lit homes')}
          title={l('看全部亮着的', '点灯中をすべて表示', 'Show all lit homes')}
          onClick={fitLit}
        >
          <LocateFixed size={18} />
        </button>
      </div>
      <div className="cy-foot" hidden={!wide && !!group}>
        <div className="cy-score" aria-live="polite">
          <p>
            {(active ? ([2, 1, 0] as Fit[]) : ([2] as Fit[])).map((f) => (
              <button
                type="button"
                key={f}
                aria-pressed={fit === f}
                title={l('列出全部', 'すべて一覧で見る', 'List them all')}
                onClick={() => {
                  open(undefined)
                  setPop(undefined)
                  turnFit(fit === f ? undefined : f)
                }}
              >
                <i className={dotOf(f)} />
                <b>
                  <Count value={counts[f]} />
                </b>
                <span>{active ? say(fitName[f], lang) : l('套房源', '件の部屋', 'homes')}</span>
              </button>
            ))}
          </p>
          {active && (
            <div
              className="cy-seg cy-slack"
              role="group"
              aria-label={l('差多少还算差一点', '「惜しい」の幅', 'How near is nearly')}
            >
              {([0, 1, 2] as Slack[]).map((s) => (
                <button
                  type="button"
                  key={s}
                  aria-pressed={want.slack === s}
                  onClick={() => set({ ...want, slack: s })}
                >
                  {
                    [
                      l('只看符合', '条件どおり', 'Exact only'),
                      l('差一点也看', 'ほぼ合うも', 'Near misses'),
                      l('再放宽', 'もっと広く', 'Wider'),
                    ][s]
                  }
                </button>
              ))}
            </div>
          )}
          {active && (
            <div className="cy-hints">
              {slow.hints.slice(0, wide ? 4 : 5).map((h) => (
                <button
                  type="button"
                  key={h.facet + h.value}
                  onClick={() => set(h.next)}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && peek(h.next)}
                  onPointerLeave={() => peek(undefined)}
                >
                  <Sparkles size={14} />
                  {hintText(h, lang)}
                  <b>+{h.gain}</b>
                </button>
              ))}
            </div>
          )}
          {active && (
            <button
              type="button"
              className="cy-share"
              onClick={() => {
                void navigator.clipboard
                  ?.writeText(location.origin + location.pathname + toHash(want))
                  .then(() => {
                    copy(true)
                    setTimeout(() => copy(false), 1800)
                  })
              }}
            >
              {copied ? <Check size={15} /> : <Link2 size={15} />}
              <span>
                {copied
                  ? l('已复制', 'コピーしました', 'Copied')
                  : l('复制这次搜索', '検索をコピー', 'Copy search')}
              </span>
            </button>
          )}
        </div>
        {fit !== undefined ? null : active ? (
          <Strip
            list={list}
            r={slow.r}
            want={slow.want}
            lang={lang}
            order={order}
            sort={sort}
            picked={picked}
            choose={visitHome}
            enter={enter}
            hot={(id) => stage.current?.setHot(id)}
          />
        ) : (
          <div className="cy-start">
            <p>
              {l(
                '说说你要什么。深绿是符合，浅绿是相对符合，灰色是不符合。',
                '濃い緑は条件どおり、薄い緑はほぼ合う、灰色は合わない部屋です。',
                'Say what you need. Deep green fits, light green nearly fits, grey does not.',
              )}
            </p>
            <div>
              {examples.map((e) => (
                <button
                  type="button"
                  key={e[0]}
                  onClick={() => {
                    const got = readSentence(say(e, lang), nothing)
                    if (got) set(got.next)
                  }}
                >
                  {say(e, lang)}
                  <ArrowRight size={14} />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      {fit !== undefined && rows && (
        <HomeList
          fit={fit}
          turn={turnFit}
          counts={counts}
          list={rows}
          r={slow.r}
          want={slow.want}
          lang={lang}
          order={order}
          sort={sort}
          picked={picked}
          choose={(id) => {
            if (!wide) turnFit(undefined)
            visitHome(id)
          }}
          enter={enter}
          hot={(id) => stage.current?.setHot(id)}
          close={() => turnFit(undefined)}
        />
      )}
      {!wide && panel && (
        <div className="cy-sheet">
          <p className="cy-live">
            <i className="cy-dot" />
            <b>{result.lit.toLocaleString('en-US')}</b>
            {active && want.slack > 0 && (
              <>
                <i className={dotOf(1)} />
                <b>{result.near.toLocaleString('en-US')}</b>
              </>
            )}
          </p>
          {panel}
        </div>
      )}
      <p className="cy-credit">
        {l('示例房源', '架空の物件', 'Sample homes')} · © OpenStreetMap · OpenMapTiles · OpenFreeMap
      </p>
    </div>
  )
}

type Ref = { current: Stage | undefined }
type Setter = (w: Want, from?: XY, live?: boolean) => void
/** A place to reach. It can be dragged, and the city answers while it moves. */
function DestPin({
  stage,
  i,
  want,
  lang,
  set,
  open,
}: {
  stage: Ref
  i: number
  want: Want
  lang: Lang
  set: Setter
  open: () => void
}) {
  const el = useRef<HTMLButtonElement>(null)
  const d = want.dests[i]!
  const drag = useRef<{ x: number; y: number; moved: boolean; frame: number }>(undefined)
  const [x, y] = toXY(d.lat, d.lng)
  useEffect(() => stage.current?.pin(el.current!, [x, y]), [stage, x, y])
  const move = (e: { clientX: number; clientY: number }, live = true) => {
    const box = el.current!.parentElement!.getBoundingClientRect(),
      s = stage.current!,
      at = s.toWorld(e.clientX - box.left, e.clientY - box.top)
    const { lat, lng } = toPoint(...at)
    let near = 0,
      far = Infinity
    for (const p of world().stops) {
      const v = Math.hypot(p.x - at[0], p.y - at[1])
      if (p.lines.length && v < far) {
        far = v
        near = p.id
      }
    }
    // Close to a station the pin snaps to it.
    const p = world().stops[near]!,
      snap = far * s.view.scale < 12
    const place = snap ? { name: p.ja, lat: p.lat, lng: p.lng } : { name: '~' + p.ja, lat, lng }
    set({ ...want, dests: want.dests.map((v, n) => (n === i ? { ...v, ...place } : v)) }, at, live)
  }
  return (
    <button
      type="button"
      ref={el}
      className="cy-pin"
      data-pin
      data-n={i}
      aria-label={placeLabel(d, lang)}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId)
        drag.current = { x: e.clientX, y: e.clientY, moved: false, frame: 0 }
      }}
      onPointerMove={(e) => {
        const g = drag.current
        if (!g || (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 5)) return
        g.moved = true
        const { clientX, clientY } = e
        cancelAnimationFrame(g.frame)
        g.frame = requestAnimationFrame(() => move({ clientX, clientY }))
      }}
      onPointerUp={(e) => {
        if (drag.current) cancelAnimationFrame(drag.current.frame)
        if (drag.current?.moved) move(e, false)
        else if (drag.current) open()
        drag.current = undefined
      }}
      onPointerCancel={() => (drag.current = undefined)}
      onKeyDown={(e) => e.key === 'Enter' && open()}
    >
      <span>
        {want.dests.length > 1 && <b>{people[i]}</b>}
        {placeLabel(d, lang)}
        <small>
          {d.max}
          {pick(lang)('分', '分', 'm')}
        </small>
      </span>
    </button>
  )
}
function Pop({
  stage,
  pop,
  want,
  lang,
  set,
  addDest,
  close,
}: {
  stage: Ref
  pop: { hit: Hit; at: XY }
  want: Want
  lang: Lang
  set: Setter
  addDest: (s: Spot) => void
  close: () => void
}) {
  const l = pick(lang),
    el = useRef<HTMLDivElement>(null),
    { hit, at } = pop,
    { stops, lines, areas } = world()
  useEffect(() => stage.current?.pin(el.current!, at), [stage, at])
  const near = useMemo(() => {
    let best = stops[0]!,
      far = Infinity
    for (const s of stops) {
      const d = Math.hypot(s.x - hit.x, s.y - hit.y)
      if (s.lines.length && d < far) {
        far = d
        best = s
      }
    }
    return best
  }, [hit, stops])
  const spot = (): Spot => ({
    name: ['', '~' + near.ja, ''],
    ...toPoint(hit.x, hit.y),
    words: '',
    kind: 'mark',
  })
  const flip = (list: string[], v: string) =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v]
  const act = (w: Want) => {
    set(w, at)
    close()
  }
  const areaButton = hit.area !== undefined && (
    <button type="button" onClick={() => act({ ...want, areas: flip(want.areas, areas[hit.area!]!.name) })}>
      <MapPin size={16} />
      {want.areas.includes(areas[hit.area]!.name)
        ? l('不看', '外す：', 'Drop ')
        : l('只看', 'エリアに追加：', 'Only ')}
      {areaName(hit.area, lang)}
    </button>
  )
  const through =
    hit.kind === 'stop'
      ? [...new Set(stops.filter((s) => s.ja === stops[hit.id]!.ja).flatMap((s) => s.lines))]
      : hit.kind === 'line'
        ? [hit.line]
        : []
  return (
    <div className="cy-pop" ref={el}>
      <div>
        <header>
          <b>
            {hit.kind === 'stop'
              ? stopName(hit.id, lang) + l('站', '駅', '')
              : hit.kind === 'line'
                ? lineLabel(hit.line, lang)
                : l(
                    stopName(near.id, lang) + '附近',
                    stopName(near.id, lang) + '付近',
                    'Near ' + stopName(near.id, lang),
                  )}
          </b>
          <button type="button" className="cy-x" aria-label={l('收起', '閉じる', 'Close')} onClick={close}>
            <X size={16} />
          </button>
        </header>
        {want.dests.length < 3 && (
          <button
            type="button"
            className="cy-main"
            onClick={() => addDest(hit.kind === 'stop' ? stopSpot(hit.id) : spot())}
          >
            <Bus size={16} />
            {l('我要去这里上班上学', 'ここに通う', 'I commute here')}
          </button>
        )}
        {hit.kind === 'stop' && (
          <button
            type="button"
            onClick={() => act({ ...want, stops: flip(want.stops, stops[hit.id]!.ja) })}
          >
            <HouseIcon size={16} />
            {want.stops.includes(stops[hit.id]!.ja)
              ? l('不限这一站', 'この駅を外す', 'Any station')
              : l('就住这站附近', 'この駅の近くに住む', 'Live near this station')}
          </button>
        )}
        {areaButton}
        {through.length > 0 && (
          <div className="cy-through">
            {through.map((i) => (
              <button
                type="button"
                key={i}
                aria-pressed={want.lines.includes(lines[i]!)}
                onClick={() => act({ ...want, lines: flip(want.lines, lines[i]!) })}
              >
                <em className="cy-line" style={{ background: lineColor(lines[i]!) }} />
                {hit.kind === 'line'
                  ? l('住这条线沿线', 'この沿線に住む', 'Live on this line')
                  : lineLabel(i, lang)}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
/** One box for places and for whole sentences. */
function Omni({ want, lang, choose }: { want: Want; lang: Lang; choose: (f: Found) => void }) {
  const l = pick(lang)
  const [q, type] = useState(''),
    [focus, setFocus] = useState(false),
    [at, move] = useState(0)
  const options = useMemo((): Found[] => {
    if (!q.trim()) return []
    const ask = readSentence(q, want),
      places = search(q, lang, 7)
    const changed = ask?.found.map((f) => {
      const g = (Object.keys(groupFacets) as Group[]).find((k) => groupFacets[k].includes(f))!
      return brief(ask.next, g, lang)
    })
    // A single place name is a place; anything longer is read as conditions first.
    return ask
      ? [{ kind: 'ask', next: ask.next, label: [...new Set(changed)].join('，') }, ...places]
      : places
  }, [q, want, lang])
  const go = (f: Found | undefined) => {
    if (!f) return
    choose(f)
    type('')
    move(0)
    ;(document.activeElement as HTMLElement | null)?.blur()
  }
  const show = focus && q.trim() !== ''
  return (
    <div
      className="cy-search"
      onFocus={() => setFocus(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setFocus(false)}
    >
      <Search size={18} />
      <input
        value={q}
        role="combobox"
        aria-expanded={show}
        aria-controls="cy-found"
        aria-label={l('搜索', '検索', 'Search')}
        placeholder={l(
          '直接说：到涩谷25分钟 8万以内 看得见河',
          '例：渋谷まで25分 8万円 川が見える',
          'Try: Shibuya 25 min, 80k, river view',
        )}
        onChange={(e) => {
          type(e.target.value)
          move(0)
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter') go(options[at])
          if (e.key === 'ArrowDown') move(Math.min(options.length - 1, at + 1))
          if (e.key === 'ArrowUp') move(Math.max(0, at - 1))
          if (e.key.startsWith('Arrow') && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')
            e.preventDefault()
        }}
      />
      {show && (
        <ul id="cy-found" role="listbox">
          {options.map((f, i) => (
            <li key={f.kind + f.label + i} role="option" aria-selected={i === at}>
              <button
                type="button"
                tabIndex={-1}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => go(f)}
              >
                {f.kind === 'ask' ? <Sparkles size={16} /> : foundIcon(f)}
                <span>{f.label}</span>
                <small>
                  {f.kind === 'ask'
                    ? evaluate(f.next).lit + l(' 套', '件', ' homes')
                    : {
                        area: l('行政区', '市区町村', 'District'),
                        stop: l('车站', '駅', 'Station'),
                        line: l('线路', '路線', 'Line'),
                        spot: l('当目的地', '行き先', 'Go here'),
                      }[f.kind]}
                </small>
              </button>
            </li>
          ))}
          {!options.length && (
            <li className="cy-none">
              {l(
                '没找到。试试车站名，或者「7万以内 朝南」',
                '見つかりません。駅名や「7万円 南向き」でどうぞ',
                'Nothing found. Try a station, or "70k south facing"',
              )}
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
function Strip({
  list,
  r,
  want,
  lang,
  order,
  sort,
  picked,
  choose,
  enter,
  hot,
}: {
  list: number[]
  r: Result
  want: Want
  lang: Lang
  order: Order
  sort: (o: Order) => void
  picked?: number
  choose: (id: number) => void
  enter: (id: number) => void
  hot: (id: number | undefined) => void
}) {
  const l = pick(lang),
    { homes } = world(),
    box = useRef<HTMLDivElement>(null)
  const [n, more] = useState(24)
  useEffect(() => {
    more(24)
    box.current?.scrollTo?.({ left: 0 })
  }, [list])
  return (
    <div className="cy-strip">
      <div className="cy-order" role="group" aria-label={l('排序', '並び替え', 'Sort')}>
        {(Object.keys(orderName) as Order[])
          .filter((o) => o !== 'fast' || want.dests.length)
          .map((o) => (
            <button type="button" key={o} aria-pressed={o === order} onClick={() => sort(o)}>
              {say(orderName[o], lang)}
            </button>
          ))}
      </div>
      <div
        className="cy-cards"
        ref={box}
        onScroll={(e) => {
          const b = e.currentTarget
          if (b.scrollLeft + b.clientWidth > b.scrollWidth - 600 && n < list.length) more(n + 24)
        }}
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY
        }}
      >
        {list.slice(0, n).map((id) => {
          const h = homes[id]!,
            full = r.state[id] === 2,
            s = h.stops[r.via[id]!]!
          const off = full ? undefined : verdicts(want, r, h, lang).filter((v) => !v.ok)
          return (
            <button
              type="button"
              className="cy-card"
              key={id}
              data-near={full ? undefined : ''}
              aria-pressed={picked === id}
              onClick={(e) => e.detail < 2 && choose(id)}
              onDoubleClick={() => enter(id)}
              onPointerEnter={(e) => e.pointerType === 'mouse' && hot(id)}
              onPointerLeave={() => hot(undefined)}
              onFocus={() => hot(id)}
              onBlur={() => hot(undefined)}
            >
              <img src={siteAsset(photosOf(id)[0]!.small)} alt="" loading="lazy" />
              <span>
                <b>{shortYen(h.monthly, lang)}</b>
                <em>
                  {layouts[h.layout]} · {h.sqm}㎡
                </em>
                <em>
                  {stopName(s.stop, lang)}{' '}
                  {l('走 ' + s.walk + ' 分', '徒歩' + s.walk + '分', s.walk + ' min')}
                </em>
                {off ? (
                  <i data-bad="">{off.map((v) => v.short).join(' · ')}</i>
                ) : want.dests.length ? (
                  <strong>
                    <TrainFront size={13} />
                    {r.trips.map((t) => Math.round(t[id]!)).join(' / ')} {l('分钟', '分', 'min')}
                  </strong>
                ) : null}
              </span>
            </button>
          )
        })}
        {!list.length && (
          <p className="cy-none">
            {l(
              '没有亮着的。点上面的建议放宽一步，或者去掉一个条件。',
              '点灯する部屋がありません。上の提案で条件をゆるめてください。',
              'Nothing is lit. Try a suggestion above, or drop a condition.',
            )}
          </p>
        )}
      </div>
    </div>
  )
}
/** A small card on the map: a picture and what matters. Twice, or the button, opens the home itself. */
function Peek({
  stage,
  id,
  held,
  found,
  want,
  r,
  lang,
  set,
  enter,
  stay,
  leave,
  close,
}: {
  stage: Ref
  id: number
  held: boolean
  found: boolean
  want: Want
  r: Result
  lang: Lang
  set: Setter
  enter: (id: number) => void
  stay: () => void
  leave: () => void
  close: () => void
}) {
  const l = pick(lang),
    { homes, stops, lines } = world(),
    h = homes[id]!,
    s = h.stops[r.via[id]!]!,
    state = r.state[id]!,
    el = useRef<HTMLElement>(null)
  useLayoutEffect(() => stage.current?.pin(el.current!, [h.x, h.y]), [stage, h, state])
  const cheap = bargain(h)
  const fix = useMemo(() => {
    if (state === 2 || !r.fails[id]) return
    const next = include(want, r, h),
      then = evaluate(next)
    return then.state[id] === 2 ? { next, gain: then.lit - r.lit } : undefined
  }, [want, r, h, id, state])
  const age = 2026 - h.built
  /** The line to catch: the one that was counted, or simply the first at the station. */
  const first = tripsOf(want, r, h)[0]?.legs[0]?.line ?? stops[s.stop]!.lines[0]!
  return (
    <aside
      className="cy-peek"
      ref={el}
      data-card
      data-held={held ? '' : undefined}
      data-state={state}
      aria-label={l('房源', '物件', 'Home')}
      onPointerEnter={stay}
      onPointerLeave={(e) => e.pointerType === 'mouse' && leave()}
      onDoubleClick={() => enter(id)}
    >
      <div className="cy-face">
        <img src={siteAsset(photosOf(id)[0]!.small)} alt="" draggable={false} />
        {held && (
          <button type="button" className="cy-x" aria-label={l('收起', '閉じる', 'Close')} onClick={close}>
            <X size={16} />
          </button>
        )}
      </div>
      {found && (
        <p className="cy-top1" data-fit={state}>
          {state === 2
            ? l('最划算的一套', 'いちばんお得', 'Best value')
            : l(
                '没有完全符合的，这套最接近',
                '条件どおりはなし。いちばん近い部屋',
                'Nothing fits fully. This is closest',
              )}
          {state === 2 && cheap >= 3 && (
            <span>{l('比同区便宜 ', '区の相場より−', 'Below area by ') + cheap}%</span>
          )}
        </p>
      )}
      <p className="cy-cost">
        <b>{yen(h.monthly)}</b>
        <span>
          {layouts[h.layout]} · {h.sqm}㎡
        </span>
      </p>
      <p>
        <img src={signUrl(lineSign(lines[first]!))} alt="" />
        {stopName(s.stop, lang)} {l('走 ' + s.walk + ' 分', '徒歩' + s.walk + '分', s.walk + ' min walk')}
        {want.dests.length > 0 && (
          <strong>
            <TrainFront size={14} />
            {r.trips.map((t) => Math.round(t[id]!)).join(' / ')}
            {l(' 分', '分', ' min')}
          </strong>
        )}
      </p>
      <p>
        {say(buildName[builds[h.build]!], lang)} ·{' '}
        {age < 1 ? l('新房', '新築', 'New') : l(age + ' 年', '築' + age + '年', age + ' yr')} · {h.floor}/
        {h.floors}
        {l(' 楼', '階', 'F')} ·{' '}
        {l(
          '朝' + say(faceName[faces[h.face]!], lang),
          say(faceName[faces[h.face]!], lang) + '向き',
          say(faceName[faces[h.face]!], lang) + '-facing',
        )}
      </p>
      {state < 2 && <Marks h={h} r={r} want={want} lang={lang} only />}
      <div className="cy-acts">
        {fix && (
          <button type="button" onClick={() => set(fix.next, [h.x, h.y])}>
            <Sparkles size={14} />
            {l('放宽到它', '条件に含める', 'Include it')} <b>+{fix.gain}</b>
          </button>
        )}
        <button type="button" className="cy-main" onClick={() => enter(id)}>
          {l('看详情', '詳しく見る', 'See the home')}
          <ArrowRight size={15} />
        </button>
      </div>
    </aside>
  )
}
