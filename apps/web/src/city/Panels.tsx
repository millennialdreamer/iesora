import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Building2, Check, Footprints, MapPin, Minus, Plus, Search, TrainFront, X } from 'lucide-react'
import { lineColor, pick, type Lang } from '@iesora/shared'
import type { Changes } from './reach'
import {
  areaName,
  buildName,
  buildNote,
  busy,
  calmName,
  changesName,
  extraName,
  faceName,
  lineLabel,
  nearName,
  placeLabel,
  popular,
  say,
  search,
  shortYen,
  spots,
  stopName,
  stopSpot,
  viewName,
  type Found,
  type Spot,
} from './words'
import {
  calmLimit,
  calms,
  evaluate,
  isSet,
  nearLimit,
  nears,
  tally,
  tallyBits,
  without,
  type Dest,
  type Facet,
  type Want,
} from './want'
import { builds, extras, faces, layouts, views, world } from './world'

export type Group =
  'place' | 'trip' | 'walk' | 'money' | 'rooms' | 'house' | 'face' | 'view' | 'near' | 'calm' | 'kit'
export const groupFacets: Record<Group, Facet[]> = {
  place: ['area', 'line', 'stop'],
  trip: ['trip'],
  walk: ['walk'],
  money: ['budget'],
  rooms: ['layout', 'sqm'],
  house: ['build', 'age', 'floor'],
  face: ['face'],
  view: ['view'],
  near: ['near'],
  calm: ['calm'],
  kit: ['extra'],
}
type Props = {
  want: Want
  lang: Lang
  /** Applies a change; the origin is where on the map the change should spread from. */
  set: (w: Want) => void
  /** Shows on the map what a choice would light, without choosing it. */
  peek: (w: Want | undefined) => void
  addDest: (s: Spot) => void
}
const flip = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

function Option({
  on,
  n,
  children,
  toggle,
  next,
  peek,
  note,
  className = '',
}: {
  on: boolean
  n?: number
  children: ReactNode
  toggle: () => void
  next: Want
  peek: Props['peek']
  note?: string
  className?: string
}) {
  return (
    <button
      type="button"
      className={'cy-opt ' + className}
      aria-pressed={on}
      data-none={n === 0 && !on ? '' : undefined}
      onClick={() => {
        peek(undefined)
        toggle()
      }}
      onPointerEnter={(e) => e.pointerType === 'mouse' && !on && peek(next)}
      onPointerLeave={() => peek(undefined)}
    >
      <span>
        {children}
        {note && <small>{note}</small>}
      </span>
      {n !== undefined && <i>{n}</i>}
    </button>
  )
}
/** Bars behind a slider: how many homes that pass everything else sit at each value. */
function Slider({
  label,
  value,
  min,
  max,
  step,
  bars,
  text,
  any,
  change,
  reverse,
  marks,
}: {
  label: string
  value: number | undefined
  min: number
  max: number
  step: number
  bars?: number[]
  text: (n: number) => string
  any: string
  change: (n: number | undefined) => void
  /** The limit is a least, not a most. */
  reverse?: boolean
  marks?: number[]
}) {
  const now = value ?? (reverse ? min : max),
    top = Math.max(1, ...(bars ?? [])),
    at = ((now - min) / (max - min)) * 100
  return (
    <div
      className="cy-slider"
      style={{ '--at': at + '%' } as CSSProperties}
      data-reverse={reverse ? '' : undefined}
    >
      <div className="cy-slider-head">
        <span>{label}</span>
        <b>{value === undefined ? any : text(value)}</b>
      </div>
      {bars && (
        <div className="cy-bars" aria-hidden="true">
          {bars.map((n, i) => {
            const v = min + ((i + 0.5) / bars.length) * (max - min)
            return (
              <i
                key={i}
                style={{ height: Math.max(3, (n / top) * 100) + '%' }}
                data-on={(reverse ? v >= now : v <= now) ? '' : undefined}
              />
            )
          })}
        </div>
      )}
      <input
        type="range"
        aria-label={label}
        aria-valuetext={value === undefined ? any : text(value)}
        min={min}
        max={max}
        step={step}
        value={now}
        onChange={(e) => {
          const n = Number(e.target.value)
          change(n === (reverse ? min : max) ? undefined : n)
        }}
      />
      {marks && (
        <div className="cy-marks">
          {marks.map((m) => (
            <button
              type="button"
              key={m}
              aria-pressed={value === m}
              onClick={() => change(value === m ? undefined : m)}
            >
              {text(m)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
export const foundIcon = (f: Found) =>
  f.kind === 'line' ? (
    <em className="cy-line" style={{ background: lineColor(world().lines[f.id]!) }} />
  ) : f.kind === 'stop' ? (
    <TrainFront size={16} />
  ) : f.kind === 'area' ? (
    <MapPin size={16} />
  ) : (
    <Building2 size={16} />
  )
function Finder({
  lang,
  hint,
  pickOne,
  only,
}: {
  lang: Lang
  hint: string
  pickOne: (f: Found) => void
  only: Found['kind'][]
}) {
  const [q, type] = useState('')
  const list = useMemo(
    () =>
      search(q, lang, 24)
        .filter((f) => only.includes(f.kind))
        .slice(0, 6),
    [q, lang, only],
  )
  const choose = (f: Found | undefined) => {
    if (!f) return
    pickOne(f)
    type('')
  }
  return (
    <div className="cy-finder">
      <Search size={16} />
      <input
        value={q}
        placeholder={hint}
        aria-label={hint}
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) choose(list[0])
        }}
      />
      {list.length > 0 && (
        <ul>
          {list.map((f) => (
            <li key={f.kind + f.label}>
              <button type="button" onClick={() => choose(f)}>
                {foundIcon(f)}
                {f.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
const placeKinds: Found['kind'][] = ['area', 'stop', 'line'],
  destKinds: Found['kind'][] = ['stop', 'spot']

function Place({ want, lang, set, peek }: Props) {
  const l = pick(lang),
    { areas, lines, stops } = world()
  const [tab, open] = useState<'area' | 'line'>(want.lines.length && !want.areas.length ? 'line' : 'area')
  const n = useMemo(() => tally(want, 'area', (h) => h.area, areas.length), [want, areas])
  const byLine = useMemo(() => {
    const r = evaluate(without(want, 'line')),
      out = new Array<number>(lines.length).fill(0)
    for (const h of world().homes)
      if (r.state[h.id] === 2) {
        const seen = new Set(
          h.stops.flatMap((s) =>
            want.walk === undefined || s.walk <= want.walk ? stops[s.stop]!.lines : [],
          ),
        )
        for (const x of seen) out[x]!++
      }
    return out
  }, [want, lines, stops])
  const order = useMemo(
    () =>
      areas
        .map((_, i) => i)
        .sort((a, b) => Number(areas[b]!.name.endsWith('区')) - Number(areas[a]!.name.endsWith('区'))),
    [areas],
  )
  const lineOrder = useMemo(
    () =>
      lines
        .map((_, i) => i)
        .filter((i) => byLine[i]! > 0 || want.lines.includes(lines[i]!))
        .sort((a, b) => byLine[b]! - byLine[a]!),
    [byLine, lines, want.lines],
  )
  return (
    <>
      <Finder
        lang={lang}
        hint={l('输入区、车站或线路', '区・駅・路線名', 'District, station or line')}
        only={placeKinds}
        pickOne={(f) => {
          if (f.kind === 'area') set({ ...want, areas: flip(want.areas, areas[f.id]!.name) })
          if (f.kind === 'line') set({ ...want, lines: flip(want.lines, lines[f.id]!) })
          if (f.kind === 'stop') set({ ...want, stops: flip(want.stops, stops[f.id]!.ja) })
        }}
      />
      <div className="cy-tabs" role="tablist">
        {(['area', 'line'] as const).map((t) => (
          <button type="button" role="tab" key={t} aria-selected={tab === t} onClick={() => open(t)}>
            {t === 'area' ? l('行政区', '市区町村', 'Districts') : l('沿线', '沿線', 'Lines')}
          </button>
        ))}
        <span>{l('也可以直接点地图', '地図を直接タップしてもOK', 'Or tap the map')}</span>
      </div>
      {want.stops.length > 0 && (
        <div className="cy-opts">
          {want.stops.map((s) => (
            <button
              type="button"
              className="cy-opt"
              aria-pressed
              key={s}
              onClick={() => set({ ...want, stops: flip(want.stops, s) })}
            >
              <span>
                {stopName(
                  stops.findIndex((x) => x.ja === s),
                  lang,
                )}
              </span>
              <X size={14} />
            </button>
          ))}
        </div>
      )}
      <div className="cy-opts cy-tall">
        {tab === 'area'
          ? order.map((i) => {
              const { name } = areas[i]!,
                next = { ...want, areas: flip(want.areas, name) }
              return (
                <Option
                  key={name}
                  on={want.areas.includes(name)}
                  n={n[i]}
                  toggle={() => set(next)}
                  next={{ ...want, areas: [name] }}
                  peek={peek}
                >
                  {areaName(i, lang)}
                </Option>
              )
            })
          : lineOrder.map((i) => {
              const name = lines[i]!,
                next = { ...want, lines: flip(want.lines, name) }
              return (
                <Option
                  key={name}
                  on={want.lines.includes(name)}
                  n={byLine[i]}
                  toggle={() => set(next)}
                  next={{ ...want, lines: [name] }}
                  peek={peek}
                >
                  <em className="cy-line" style={{ background: lineColor(name) }} />
                  {lineLabel(i, lang)}
                </Option>
              )
            })}
      </div>
    </>
  )
}
export const people = ['A', 'B', 'C']
function Trip({ want, lang, set, peek, addDest }: Props) {
  const l = pick(lang),
    { stops } = world()
  const edit = (i: number, d: Partial<Dest>): Want => ({
    ...want,
    dests: want.dests.map((x, n) => (n === i ? { ...x, ...d } : x)),
  })
  const counts = useMemo(
    () =>
      want.dests.map((_, i) =>
        ([0, 1, 2, 3] as Changes[]).map((changes) => evaluate(edit(i, { changes })).lit),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [want],
  )
  return (
    <>
      {want.dests.map((d, i) => (
        <section className="cy-dest" key={d.name + d.lat}>
          <header>
            <b className="cy-flag" data-n={i}>
              {people[i]}
            </b>
            <strong>{placeLabel(d, lang)}</strong>
            <button
              type="button"
              className="cy-x"
              aria-label={l('去掉', '外す', 'Remove') + ' ' + placeLabel(d, lang)}
              onClick={() => set({ ...want, dests: want.dests.filter((_, n) => n !== i) })}
            >
              <X size={16} />
            </button>
          </header>
          <Slider
            label={l('门到门', 'ドアtoドア', 'Door to door')}
            value={d.max}
            min={10}
            max={75}
            step={5}
            text={(n) => n + l(' 分钟内', '分以内', ' min')}
            any={'75' + l(' 分钟内', '分以内', ' min')}
            change={(n) => set(edit(i, { max: n ?? 75 }))}
          />
          <div className="cy-seg" role="group" aria-label={l('换乘', '乗換', 'Changes')}>
            {([0, 1, 2, 3] as Changes[]).map((changes) => (
              <Option
                key={changes}
                on={d.changes === changes}
                n={counts[i]?.[changes]}
                toggle={() => set(edit(i, { changes }))}
                next={edit(i, { changes })}
                peek={peek}
              >
                {say(changesName[changes], lang)}
              </Option>
            ))}
          </div>
        </section>
      ))}
      {want.dests.length < 3 && (
        <>
          <Finder
            lang={lang}
            hint={
              want.dests.length
                ? l('再加一个地方，比如另一半的公司', 'もう1か所（同居人の職場など）', 'Add another place')
                : l(
                    '去哪儿？车站、公司附近、学校、景点',
                    '行き先：駅・学校・場所',
                    'Where to? Station, school, place',
                  )
            }
            only={destKinds}
            pickOne={(f) => addDest(f.kind === 'stop' ? stopSpot(f.id) : (f as { spot: Spot }).spot)}
          />
          <div className="cy-opts">
            {popular
              .filter((p) => !want.dests.some((d) => d.name === p))
              .map((ja) => {
                const id = stops.findIndex((s) => s.ja === ja)
                return (
                  <button type="button" className="cy-opt" key={ja} onClick={() => addDest(stopSpot(id))}>
                    <span>{stopName(id, lang)}</span>
                  </button>
                )
              })}
            {spots
              .filter((s) => busy.includes(s.name[1]))
              .map((s) => (
                <button type="button" className="cy-opt" key={s.name[0]} onClick={() => addDest(s)}>
                  <span>{say(s.name, lang)}</span>
                </button>
              ))}
          </div>
          <p className="cy-tip">
            {l(
              '在地图上长按或右键，任何一点都能当目的地。图钉可以拖。',
              '地図を長押し／右クリックで好きな地点を行き先に。ピンは動かせます。',
              'Long-press or right-click anywhere on the map. Pins can be dragged.',
            )}
          </p>
        </>
      )}
    </>
  )
}
function Money({ want, lang, set }: Props) {
  const l = pick(lang),
    min = 40000,
    max = 200000
  const bars = useMemo(
    () =>
      tally(want, 'budget', (h) => Math.min(31, Math.floor(((h.monthly - min) / (max - min)) * 32)), 32),
    [want],
  )
  return (
    <>
      <Slider
        label={l('每月最多（含管理费）', '月額上限（管理費込）', 'Most per month, fees included')}
        value={want.budget}
        min={min}
        max={max}
        step={5000}
        bars={bars}
        text={(n) => shortYen(n, lang)}
        any={l('不限', '上限なし', 'Any')}
        change={(budget) =>
          set({
            ...want,
            budget,
            least: want.least && budget && want.least >= budget ? undefined : want.least,
          })
        }
        marks={[60000, 70000, 80000, 100000, 120000]}
      />
      <Slider
        label={l('每月至少', '月額下限', 'At least')}
        value={want.least}
        min={min}
        max={max}
        step={5000}
        reverse
        text={(n) => shortYen(n, lang)}
        any={l('不限', '下限なし', 'Any')}
        change={(least) =>
          set({
            ...want,
            least,
            budget: want.budget && least && least >= want.budget ? undefined : want.budget,
          })
        }
      />
    </>
  )
}
function Walk({ want, lang, set }: Props) {
  const l = pick(lang)
  const bars = useMemo(() => tally(want, 'walk', (h) => Math.min(19, h.stops[0]!.walk - 1), 20), [want])
  return (
    <Slider
      label={l('走到车站', '駅まで徒歩', 'Walk to the station')}
      value={want.walk}
      min={1}
      max={21}
      step={1}
      bars={bars}
      text={(n) => n + l(' 分钟内', '分以内', ' min')}
      any={l('不限', '指定なし', 'Any')}
      change={(walk) => set({ ...want, walk })}
      marks={[3, 5, 7, 10, 15]}
    />
  )
}
function Rooms({ want, lang, set, peek }: Props) {
  const l = pick(lang)
  const n = useMemo(() => tally(want, 'layout', (h) => h.layout, layouts.length), [want])
  const bars = useMemo(
    () => tally(want, 'sqm', (h) => Math.min(23, Math.floor((h.sqm - 12) / 2)), 24),
    [want],
  )
  return (
    <>
      <div className="cy-opts cy-rooms">
        {layouts.map((x, i) => {
          const next = { ...want, layouts: flip(want.layouts, x) }
          return (
            <Option
              key={x}
              on={want.layouts.includes(x)}
              n={n[i]}
              toggle={() => set(next)}
              next={{ ...want, layouts: [x] }}
              peek={peek}
            >
              <Plan kind={i} />
              {x}
            </Option>
          )
        })}
      </div>
      <Slider
        label={l('面积至少', '広さ下限', 'At least')}
        value={want.sqm}
        min={12}
        max={60}
        step={2}
        reverse
        bars={bars}
        text={(v) => v + '㎡+'}
        any={l('不限', '指定なし', 'Any')}
        change={(sqm) => set({ ...want, sqm })}
        marks={[18, 20, 25, 30, 40]}
      />
    </>
  )
}
/** Small plans: rooms as boxes, so 1K and 1LDK are understood without reading. */
function Plan({ kind }: { kind: number }) {
  const cut = [[], [11], [13], [15], [10, 18], [12, 20], [10, 17, 23]][kind]!
  return (
    <svg viewBox="0 0 30 20" width="36" height="24" aria-hidden="true">
      <rect x="1" y="1" width="28" height="18" rx="1.5" />
      {cut.map((x, i) => (
        <path key={x} d={i === 2 ? 'M17 10H29' : 'M' + x + ' 1V' + (kind > 3 && i === 0 ? '19' : '13')} />
      ))}
      <path className="win" d="M8 19H22" />
    </svg>
  )
}
function House({ want, lang, set, peek }: Props) {
  const l = pick(lang)
  const n = useMemo(() => tally(want, 'build', (h) => h.build, builds.length), [want])
  const ages = useMemo(
    () => tally(want, 'age', (h) => Math.min(22, Math.floor((2026 - h.built) / 2)), 23),
    [want],
  )
  return (
    <>
      <div className="cy-opts cy-builds">
        {builds.map((x, i) => {
          const next = { ...want, builds: flip(want.builds, x) }
          return (
            <Option
              key={x}
              on={want.builds.includes(x)}
              n={n[i]}
              toggle={() => set(next)}
              next={{ ...want, builds: [x] }}
              peek={peek}
              note={say(buildNote[x], lang)}
            >
              {say(buildName[x], lang)}
            </Option>
          )
        })}
      </div>
      <Slider
        label={l('楼龄', '築年数', 'Building age')}
        value={want.age}
        min={1}
        max={46}
        step={1}
        bars={ages}
        text={(v) => v + l(' 年内', '年以内', ' yr')}
        any={l('不限', '指定なし', 'Any')}
        change={(age) => set({ ...want, age })}
        marks={[3, 5, 10, 15, 20, 30]}
      />
      <div className="cy-seg" role="group" aria-label={l('楼层', '階', 'Floor')}>
        {([undefined, 2, 3, 5, 8, 12] as const).map((floor) => (
          <Option
            key={floor ?? 0}
            on={want.floor === floor}
            toggle={() => set({ ...want, floor })}
            next={{ ...want, floor }}
            peek={peek}
          >
            {floor ? floor + l(' 楼起', '階以上', 'F+') : l('楼层不限', '階指定なし', 'Any floor')}
          </Option>
        ))}
      </div>
    </>
  )
}
/** A compass: each wedge is a side of the building, and its reach shows how many homes face that way. */
function Compass({ want, lang, set, peek }: Props) {
  const l = pick(lang)
  const n = useMemo(() => tally(want, 'face', (h) => h.face, 8), [want])
  const top = Math.max(1, ...n)
  const wedge = (i: number, r0: number, r1: number) => {
    const p = (a: number, r: number) => {
      const t = ((a - 90) * Math.PI) / 180
      return (Math.cos(t) * r).toFixed(1) + ' ' + (Math.sin(t) * r).toFixed(1)
    }
    const a = i * 45 - 21.5,
      b = i * 45 + 21.5
    return `M${p(a, r0)}L${p(a, r1)}A${r1} ${r1} 0 0 1 ${p(b, r1)}L${p(b, r0)}A${r0} ${r0} 0 0 0 ${p(a, r0)}`
  }
  const quick: [string, typeof want.faces][] = [
    [l('有太阳', '日当たり', 'Sunny'), ['SE', 'S', 'SW']],
    [l('早上有光', '朝日', 'Morning sun'), ['E', 'SE']],
    [l('下午有光', '午後の日', 'Afternoon sun'), ['SW', 'W']],
  ]
  return (
    <div className="cy-compass">
      <svg viewBox="-112 -112 224 224" role="group" aria-label={l('朝向', '向き', 'Facing')}>
        {faces.map((f, i) => {
          const on = want.faces.includes(f),
            next = { ...want, faces: flip(want.faces, f) },
            t = ((i * 45 - 90) * Math.PI) / 180
          const toggle = () => {
            peek(undefined)
            set(next)
          }
          return (
            <g
              key={f}
              role="button"
              tabIndex={0}
              aria-pressed={on}
              aria-label={say(faceName[f], lang) + ' ' + n[i]}
              onClick={toggle}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return
                e.preventDefault()
                toggle()
              }}
              onPointerEnter={(e) => e.pointerType === 'mouse' && !on && peek({ ...want, faces: [f] })}
              onPointerLeave={() => peek(undefined)}
            >
              <path className="seat" d={wedge(i, 30, 108)} />
              <path className="fill" d={wedge(i, 30, 34 + (n[i]! / top) * 74)} />
              <text x={Math.cos(t) * 78} y={Math.sin(t) * 78 - 4}>
                {say(faceName[f], lang)}
              </text>
              <text className="n" x={Math.cos(t) * 78} y={Math.sin(t) * 78 + 11}>
                {n[i]}
              </text>
            </g>
          )
        })}
        <path className="needle" d="M0-20L6 0L0 20L-6 0Z" />
        <path className="north" d="M0-20L6 0H-6Z" />
      </svg>
      <div className="cy-opts">
        {quick.map(([name, list]) => {
          const on = list.length === want.faces.length && list.every((f) => want.faces.includes(f))
          return (
            <Option
              key={name}
              on={on}
              toggle={() => set({ ...want, faces: on ? [] : list })}
              next={{ ...want, faces: list }}
              peek={peek}
            >
              {name}
            </Option>
          )
        })}
      </div>
    </div>
  )
}
const viewPaint: Record<(typeof views)[number], ReactNode> = {
  sea: (
    <>
      <circle cx="44" cy="14" r="7" className="sun" />
      <path d="M0 26q8-5 16 0t16 0 16 0 16 0V40H0Z" className="water" />
    </>
  ),
  river: <path d="M24 0C10 14 52 20 26 40H52C70 22 34 14 44 0Z" className="water" />,
  park: (
    <>
      <circle cx="20" cy="20" r="11" className="leaf" />
      <circle cx="42" cy="23" r="9" className="leaf" />
      <path d="M20 22V38M42 24V38" />
    </>
  ),
  tower: <path d="M32 3V12M32 10L22 38M32 10L42 38M27 24H37M24 32H40" className="red" />,
  skytree: <path d="M32 2V12M29 12L27 38M35 12L37 38M27 14H37M28 21H36" className="blue" />,
  fuji: (
    <>
      <path d="M4 38L26 12H38L60 38Z" className="hill" />
      <path d="M26 12H38L43 18 37 16 32 20 28 16 21 18Z" className="snow" />
    </>
  ),
}
function Views({ want, lang, set, peek }: Props) {
  const l = pick(lang)
  const n = useMemo(() => tallyBits(want, 'view', (h) => h.views, views.length), [want])
  return (
    <>
      <div className="cy-views">
        {views.map((v, i) => {
          const next = { ...want, views: flip(want.views, v) }
          return (
            <Option
              key={v}
              on={want.views.includes(v)}
              n={n[i]}
              toggle={() => set(next)}
              next={{ ...want, views: [v] }}
              peek={peek}
            >
              <svg viewBox="0 0 64 40" aria-hidden="true">
                {viewPaint[v]}
              </svg>
              {say(viewName[v], lang)}
            </Option>
          )
        })}
      </div>
      <p className="cy-tip">
        {l(
          '选多个时，看得见其中一个就亮。就在旁边但看不见的会微亮。',
          '複数選ぶと、どれか1つ見えれば点灯。近いけど見えない部屋は淡く光ります。',
          'Any one of them is enough. Homes close by without the view glow faintly.',
        )}
      </p>
    </>
  )
}
function Nearby({ want, lang, set, peek }: Props) {
  const l = pick(lang)
  const n = useMemo(() => {
    const r = evaluate(without(want, 'near')),
      out = nears.map(() => 0)
    for (const h of world().homes)
      if (r.state[h.id] === 2)
        nears.forEach((k, i) => {
          const at = ({ sea: 0, river: 1, park: 2, campus: 3, hospital: 4 } as Record<string, number>)[k]
          if (
            at === undefined ? h.extras & (1 << extras.indexOf(k as 'store')) : h.far[at]! <= nearLimit[k]!
          )
            out[i]!++
        })
    return out
  }, [want])
  return (
    <div className="cy-opts">
      {nears.map((k, i) => {
        const next = { ...want, near: flip(want.near, k) },
          m = nearLimit[k] ?? 300
        return (
          <Option
            key={k}
            on={want.near.includes(k)}
            n={n[i]}
            toggle={() => set(next)}
            next={{ ...want, near: [k] }}
            peek={peek}
            note={l('走 ', '徒歩', '') + Math.ceil(m / 80) + l(' 分钟', '分', ' min walk')}
          >
            {say(nearName[k], lang)}
          </Option>
        )
      })}
    </div>
  )
}
function Calm({ want, lang, set, peek }: Props) {
  const l = pick(lang)
  const n = useMemo(() => {
    const r = evaluate(without(want, 'calm'))
    return calms.map(
      (k) =>
        world().homes.filter((h) => r.state[h.id] === 2 && h.far[k === 'rail' ? 5 : 6] >= calmLimit[k])
          .length,
    )
  }, [want])
  return (
    <div className="cy-opts">
      {calms.map((k, i) => {
        const next = { ...want, calm: flip(want.calm, k) }
        return (
          <Option
            key={k}
            on={want.calm.includes(k)}
            n={n[i]}
            toggle={() => set(next)}
            next={{ ...want, calm: [k] }}
            peek={peek}
            note={l('离开 ', '', '') + calmLimit[k] + l(' 米以上', 'm以上', ' m or more')}
          >
            {say(calmName[k], lang)}
          </Option>
        )
      })}
    </div>
  )
}
function Kit({ want, lang, set, peek }: Props) {
  const n = useMemo(() => {
    const r = evaluate(want)
    // Every feature has to be there, so the count is what is left after adding this one.
    return extras.map(
      (_, i) => world().homes.filter((h) => r.state[h.id] === 2 && h.extras & (1 << i)).length,
    )
  }, [want])
  return (
    <div className="cy-opts">
      {extras.map((k, i) =>
        k === 'store' || k === 'market' ? null : (
          <Option
            key={k}
            on={want.extras.includes(k)}
            n={n[i]}
            toggle={() => set({ ...want, extras: flip(want.extras, k) })}
            next={{ ...want, extras: [...want.extras, k] }}
            peek={peek}
          >
            {say(extraName[k], lang)}
          </Option>
        ),
      )}
    </div>
  )
}
const bodies: Record<Group, (p: Props) => ReactNode> = {
  place: Place,
  trip: Trip,
  walk: Walk,
  money: Money,
  rooms: Rooms,
  house: House,
  face: Compass,
  view: Views,
  near: Nearby,
  calm: Calm,
  kit: Kit,
}
/** The one panel that is open, with the switch that says whether its condition may bend. */
export function Panel({
  group,
  close,
  title,
  ...p
}: Props & { group: Group; close: () => void; title: string }) {
  const l = pick(p.lang),
    Body = bodies[group],
    own = groupFacets[group].filter((f) => isSet(p.want, f))
  const firm = own.length > 0 && own.every((f) => p.want.must.includes(f))
  return (
    <div className="cy-panel" role="dialog" aria-label={title} data-group={group}>
      <header>
        <h2>{title}</h2>
        {own.length > 0 && (
          <>
            <button
              type="button"
              className="cy-firm"
              aria-pressed={firm}
              title={l(
                '必须满足时，差一点的也不亮',
                '必須にすると、惜しい部屋も消えます',
                'When it is a must, near misses go dark',
              )}
              onClick={() =>
                p.set({
                  ...p.want,
                  must: firm
                    ? p.want.must.filter((f) => !own.includes(f))
                    : [...new Set([...p.want.must, ...own])],
                })
              }
            >
              {firm ? <Check size={14} /> : <Footprints size={14} />}
              {firm ? l('必须', '必須', 'Must') : l('差一点也行', '惜しくてもOK', 'Can bend')}
            </button>
            <button type="button" className="cy-clear" onClick={() => p.set(own.reduce(without, p.want))}>
              {l('清除', 'クリア', 'Clear')}
            </button>
          </>
        )}
        <button type="button" className="cy-x" aria-label={l('收起', '閉じる', 'Close')} onClick={close}>
          <X size={18} />
        </button>
      </header>
      <div className="cy-body">
        <Body {...p} />
      </div>
    </div>
  )
}
export const ZoomIcons = { Plus, Minus }
