import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, Check, Footprints, Link2, X } from 'lucide-react'
import {
  facingAngle,
  floorOf,
  lineColor,
  pick,
  roomName,
  sunHours,
  sunIn,
  yen,
  type Lang,
} from '@iesora/shared'
import { useLook } from '../looks/look'
import { siteAsset, SiteLink } from '../sitePaths'
import { go, useShell } from '../state'
import { ThemeButton, useDark } from '../theme'
import type { Place } from './around'
import { kinds, type Kind } from './brands'
import type { Block, Shot } from './Block'
import { canDraw } from './canDraw'
import { tripsOf, verdicts, type Trip } from './detail'
import { cityInk, lineInk } from './ink'
import { Marks } from './List'
import { photosOf } from './photos'
import { kindLook, lineSign, ownerOf, ownerSign, signOf, signUrl } from './signs'
import {
  areaName,
  buildName,
  extraName,
  faceName,
  hans,
  lineLabel,
  placeLabel,
  say,
  shortYen,
  stopName,
  viewName,
} from './words'
import { evaluate, fromHash, nothing, toHash, type Want } from './want'
import { builds, extras, faces, layouts, METRES, views, world, type CityHome } from './world'

const hubs = ['新宿', '渋谷', '東京', '池袋', '品川', '上野']
/** A made-up home in full: pictures, figures, the building itself and everything within 500 metres. */
import { cityPropertyId } from '@iesora/shared'
export default function Unit({ id }: { id: number }) {
  const { lang } = useShell(),
    l = pick(lang),
    { homes, stops, lines } = world(),
    h = homes[id]!
  const [want] = useState(() => fromHash(location.hash))
  const r = useMemo(() => evaluate(want), [want])
  const s = h.stops[r.via[id] ?? 0] ?? h.stops[0]!
  const [places, setPlaces] = useState<Place[]>([])
  const [place, choose] = useState<Place>()
  const [shown, show] = useState<Set<Kind | 'station'>>(() => new Set(['station', ...kinds]))
  const [copied, copy] = useState(false)
  useEffect(() => {
    let current = true
    void import('./around').then((m) => current && setPlaces(m.nearby(h)))
    return () => {
      current = false
    }
  }, [h])
  useEffect(() => {
    document.title =
      shortYen(h.monthly, lang) +
      ' · ' +
      stopName(s.stop, lang) +
      ' ' +
      layouts[h.layout] +
      ' · 住晴 Iesora'
  }, [h, s, lang])
  const nameOf = useMemo(
    () => (p: Place) =>
      p.stop === undefined
        ? lang === 'zh' && !p.brand
          ? hans(p.name)
          : p.name
        : stopName(p.stop, lang) + l('站', '駅', ' Sta.'),
    [lang, l],
  )
  const draw = (p: Place) =>
    p.stop === undefined ? signOf(p.kind, p.brand) : ownerSign(ownerOf(lines[stops[p.stop]!.lines[0]!]!))
  const face = faces[h.face]!,
    age = 2026 - h.built,
    floorText = h.floor + ' / ' + h.floors + l(' 楼', '階', 'F')
  const checks = verdicts(want, r, h, lang)
  const facts: [string, ReactNode][] = [
    [l('户型', '間取り', 'Layout'), layouts[h.layout]],
    [l('面积', '面積', 'Size'), h.sqm + '㎡'],
    [l('楼层', '階', 'Floor'), floorText],
    [l('朝向', '向き', 'Facing'), say(faceName[face], lang)],
    [l('结构', '構造', 'Structure'), say(buildName[builds[h.build]!], lang)],
    [l('楼龄', '築年数', 'Age'), age < 1 ? l('新房', '新築', 'New') : age + l(' 年', '年', ' years')],
    [l('建成', '竣工', 'Built'), h.built + l(' 年', '年', '')],
    [l('每平米', '1㎡あたり', 'Per ㎡'), yen(Math.round(h.monthly / h.sqm))],
  ]
  const seen = views.filter((_, i) => h.views & (1 << i))
  const back = () => {
    if (history.length > 1 && cameFromMap()) history.back()
    else go(location.hash ? '/city' + toHash(want) : '/explore')
  }
  return (
    <div className="un">
      <header className="un-bar">
        <button type="button" onClick={back}>
          <ArrowLeft size={18} />
          {l('回到地图', '地図に戻る', 'Back to map')}
        </button>
        <SiteLink className="cy-brand" href="/" aria-label="住晴 Iesora">
          <img src={siteAsset('/icon.svg')} alt="" />
          <b>住晴</b>
        </SiteLink>
        <span>
          <button
            type="button"
            onClick={() =>
              void navigator.clipboard?.writeText(location.href).then(() => {
                copy(true)
                setTimeout(() => copy(false), 1800)
              })
            }
          >
            {copied ? <Check size={17} /> : <Link2 size={17} />}
            <i>
              {copied
                ? l('已复制', 'コピーしました', 'Copied')
                : l('复制链接', 'リンクをコピー', 'Copy link')}
            </i>
          </button>
          <ThemeButton />
        </span>
      </header>
      <main>
        <section className="un-top">
          <Photos id={id} lang={lang} />
          <div className="un-price">
            <SiteLink className="iv-primary" href={'/rent/' + cityPropertyId(id)}>
              {l('查看房源与预约', '物件詳細・内見', 'Listing & visits')}
            </SiteLink>
            <p>
              <b>{yen(h.monthly)}</b>
              <small>{l('/月，含管理费', '/月（管理費込）', '/month with fees')}</small>
            </p>
            <h1>
              {areaName(h.area, lang)} · {layouts[h.layout]} · {h.sqm}㎡
            </h1>
            <ul className="un-stops">
              {h.stops.map((x) => (
                <li key={x.stop}>
                  {[
                    ...new Map(
                      stops[x.stop]!.lines.map((i) => [signUrl(lineSign(lines[i]!)), i]),
                    ).entries(),
                  ]
                    .slice(0, 5)
                    .map(([src, i]) => (
                      <img key={i} src={src} alt={lineLabel(i, lang)} title={lineLabel(i, lang)} />
                    ))}
                  <strong>{stopName(x.stop, lang)}</strong>
                  <span>{l('走 ' + x.walk + ' 分', '徒歩' + x.walk + '分', x.walk + ' min')}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <Model
          h={h}
          lang={lang}
          places={places}
          nameOf={nameOf}
          draw={draw}
          place={place}
          choose={choose}
          shown={shown}
          show={show}
        />
        <div className="un-data">
          <Card title={l('基本数据', '基本データ', 'Key facts')} className="un-wide">
            <dl className="un-facts">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <ul className="un-kit">
              {extras.map((x, i) => (
                <li key={x} data-off={h.extras & (1 << i) ? undefined : ''}>
                  {h.extras & (1 << i) ? <Check size={15} /> : <X size={15} />}
                  {say(extraName[x], lang)}
                </li>
              ))}
            </ul>
          </Card>
          {checks.length > 0 && (
            <Card title={l('和你的条件比', '希望条件との比較', 'Against what you asked for')}>
              <Marks h={h} r={r} want={want} lang={lang} />
            </Card>
          )}
          <Money h={h} lang={lang} />
          <Compare h={h} lang={lang} />
          <Sun h={h} lang={lang} />
          <Card title={l('房间布局', '間取り図', 'Floor plan')}>
            <Plan h={h} lang={lang} />
          </Card>
          <Trips h={h} want={want} lang={lang} />
          <Around
            places={places}
            nameOf={nameOf}
            draw={draw}
            lang={lang}
            place={place}
            choose={choose}
            seen={seen.map((v) => say(viewName[v], lang))}
            h={h}
          />
          <Alike h={h} lang={lang} want={want} />
        </div>
        <p className="un-note">
          {l(
            '示例房源，照片为示意。',
            '架空の物件です。写真はイメージです。',
            'A sample home with sample photos.',
          )}{' '}
          © OpenStreetMap · OpenMapTiles · OpenFreeMap
        </p>
      </main>
    </div>
  )
}
const cameFromMap = () => !!(history.state as { map?: boolean } | null)?.map

function Card({
  title,
  children,
  className = '',
  aside,
}: {
  title: string
  children: ReactNode
  className?: string
  aside?: ReactNode
}) {
  return (
    <section className={'un-card ' + className}>
      <header>
        <h2>{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  )
}
function Photos({ id, lang }: { id: number; lang: Lang }) {
  const pics = photosOf(id),
    [at, turn] = useState(0),
    l = pick(lang)
  return (
    <div className="un-photos">
      <button
        type="button"
        aria-label={l('下一张照片', '次の写真', 'Next photo')}
        onClick={() => turn((at + 1) % pics.length)}
      >
        <img src={siteAsset(pics[at]!.large)} alt="" />
      </button>
      <div>
        {pics.map((p, i) => (
          <button
            type="button"
            key={p.kind}
            aria-pressed={i === at}
            aria-label={String(i + 1)}
            onClick={() => turn(i)}
          >
            <img src={siteAsset(p.small)} alt="" />
          </button>
        ))}
      </div>
    </div>
  )
}
function Model({
  h,
  lang,
  places,
  nameOf,
  draw,
  place,
  choose,
  shown,
  show,
}: {
  h: CityHome
  lang: Lang
  places: Place[]
  nameOf: (p: Place) => string
  draw: (p: Place) => string
  place: Place | undefined
  choose: (p: Place | undefined) => void
  shown: Set<Kind | 'station'>
  show: (s: Set<Kind | 'station'>) => void
}) {
  const l = pick(lang),
    look = useLook(),
    dark = useDark(),
    ink = useMemo(() => cityInk(look, dark), [look, dark])
  const host = useRef<HTMLDivElement>(null),
    label = useRef<HTMLDivElement>(null),
    block = useRef<Block>(undefined)
  const [shot, aim] = useState<Shot>('room'),
    [state, set] = useState<'wait' | 'on' | 'none'>(() => (canDraw() ? 'wait' : 'none'))
  const month = new Date().getMonth() + 1,
    face = faces[h.face]!
  const [hour, turn] = useState(() => {
    const s = sunHours(face, month)
    return s ? Math.round((s.from + s.to) / 2) : 12
  })
  const now = useRef({ ink, lang, choose, nameOf, draw })
  now.current = { ink, lang, choose, nameOf, draw }
  useEffect(() => {
    if (!places.length || !canDraw()) return
    let gone = false,
      made: Block | undefined
    void import('./Block')
      .then(({ Block }) => {
        if (gone) return
        const { ink, lang, nameOf } = now.current
        Block.colours = world().lines.map((n) => lineInk(lineColor(n), ink.night))
        made = new Block(
          host.current!,
          label.current!,
          h,
          facingAngle(face) ?? 180,
          places,
          (p) => now.current.nameOf(p),
          ink,
          lang,
          {
            pick: (p) => now.current.choose(p),
            ready: () => set('on'),
          },
        )
        void nameOf
        made.draw = (p) => now.current.draw(p)
        block.current = made
      })
      .catch(() => set('none'))
    return () => {
      gone = true
      block.current = undefined
      made?.remove()
    }
  }, [h, face, places])
  useEffect(() => block.current?.dress(ink, lang), [ink, lang])
  useEffect(() => {
    if (state === 'on') block.current?.sun(hour, month)
  }, [hour, month, state, ink])
  useEffect(() => block.current?.setKinds(shown), [shown, state])
  useEffect(() => block.current?.choose(place), [place])
  const counts = new Map<Kind | 'station', number>()
  for (const p of places) counts.set(p.kind, (counts.get(p.kind) ?? 0) + 1)
  const all = shown.size > kinds.length
  const bright = sunIn(face, hour, month)
  const go = (s: Shot) => {
    aim(s)
    choose(undefined)
    block.current?.look(s)
  }
  return (
    <section className="un-model" aria-label={l('立体地图', '3Dマップ', '3D map')}>
      <div className="un-gl" ref={host} />
      <div className="un-tag" ref={label} aria-hidden="true">
        <span>
          {l('这间 · ' + h.floor + ' 楼', 'この部屋・' + h.floor + '階', 'This home · ' + h.floor + 'F')}
        </span>
      </div>
      {state !== 'on' && (
        <p className="un-wait">
          {state === 'wait'
            ? l('正在搭这栋楼…', '建物を組み立て中…', 'Building the model…')
            : l(
                '这个浏览器画不了立体地图',
                'このブラウザでは3D地図を表示できません',
                'This browser cannot draw the 3D map',
              )}
        </p>
      )}
      <div className="un-kinds" role="group" aria-label={l('周边', '周辺', 'Nearby')}>
        <button type="button" aria-pressed={all} onClick={() => show(new Set(['station', ...kinds]))}>
          {l('全部', 'すべて', 'All')} <b>{places.length}</b>
        </button>
        {(['station', ...kinds] as const)
          .filter((k) => counts.get(k))
          .map((k) => (
            <button
              type="button"
              key={k}
              aria-pressed={!all && shown.has(k)}
              onClick={() => {
                const next = all ? new Set<Kind | 'station'>([k]) : new Set(shown)
                if (!all) next[next.has(k) ? 'delete' : 'add'](k)
                show(next.size ? next : new Set(['station', ...kinds]))
                if (shot !== 'area') go('area')
              }}
            >
              <img src={signUrl(signOf(k, 0))} alt="" />
              {say(kindLook[k][0], lang)} <b>{counts.get(k)}</b>
            </button>
          ))}
      </div>
      <div className="un-shots">
        <div className="cy-seg" role="group">
          {(
            [
              ['room', l('这间', '部屋', 'Home')],
              ['house', l('整栋', '建物', 'Building')],
              ['area', l('周围 500 米', '周辺500m', '500 m around')],
              ['top', l('俯视', '真上', 'From above')],
            ] as const
          ).map(([k, n]) => (
            <button type="button" key={k} aria-pressed={shot === k} onClick={() => go(k)}>
              {n}
            </button>
          ))}
        </div>
        <label className="un-hour" data-sun={bright ? '' : undefined}>
          <span>
            {hour}
            {l(' 点', '時', ':00')} ·{' '}
            {bright
              ? l('照得进来', '日が入る', 'Sun comes in')
              : l('没有直射', '直射なし', 'No direct sun')}
          </span>
          <input
            type="range"
            min={5}
            max={19}
            value={hour}
            aria-label={l('几点的太阳', '太陽の時刻', 'Hour of the sun')}
            onChange={(e) => turn(+e.target.value)}
          />
        </label>
      </div>
      {place && (
        <div className="un-place">
          <img src={signUrl(draw(place))} alt="" />
          <p>
            <b>{nameOf(place)}</b>
            {say(kindLook[place.kind][0], lang)} · {place.metres} m ·{' '}
            {l('走 ' + place.walk + ' 分', '徒歩' + place.walk + '分', place.walk + ' min walk')}
          </p>
          <button
            type="button"
            className="cy-x"
            aria-label={l('收起', '閉じる', 'Close')}
            onClick={() => choose(undefined)}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </section>
  )
}
function Money({ h, lang }: { h: CityHome; lang: Lang }) {
  const l = pick(lang),
    free = !!(h.extras & (1 << extras.indexOf('nokey')))
  const rows: [string, number, string][] = [
    [l('第一个月', '初月の家賃等', 'First month'), h.monthly, ''],
    [l('押金', '敷金', 'Deposit'), h.rent, l('退房时结算', '退去時に精算', 'Settled when you leave')],
    [l('礼金', '礼金', 'Key money'), free ? 0 : h.rent, l('不退', '返金なし', 'Not returned')],
    [l('中介费', '仲介手数料', 'Agency fee'), Math.round(h.rent * 1.1), ''],
    [l('保证公司', '保証会社', 'Guarantor'), Math.round(h.monthly * 0.5), ''],
    [l('火灾保险和换锁', '火災保険・鍵交換', 'Insurance and lock'), 40000, ''],
  ]
  const sum = rows.reduce((a, x) => a + x[1], 0),
    tones = ['#f0501e', '#1f5fe0', '#7a5195', '#0aa06e', '#e8a100', '#8c97ab']
  return (
    <Card title={l('要花多少钱', '費用', 'What it costs')}>
      <p className="un-split">
        <span>
          {l('房租', '家賃', 'Rent')} <b>{yen(h.rent)}</b>
        </span>
        <span>
          {l('管理费', '管理費', 'Fees')} <b>{h.fee ? yen(h.fee) : l('无', 'なし', 'None')}</b>
        </span>
      </p>
      <p className="un-sum">
        {l('入住时一共约', '入居時の合計（目安）', 'To move in, about')} <b>{yen(sum)}</b>
      </p>
      <div className="un-stack" aria-hidden="true">
        {rows.map(([k, v], i) => v > 0 && <i key={k} style={{ flexGrow: v, background: tones[i] }} />)}
      </div>
      <ul className="un-rows">
        {rows.map(([k, v, n], i) => (
          <li key={k}>
            <i style={{ background: tones[i] }} />
            <span>
              {k}
              {n && v > 0 && <small>{n}</small>}
            </span>
            <b>{v ? yen(v) : l('免', '0円', 'Free')}</b>
          </li>
        ))}
      </ul>
    </Card>
  )
}
/** Where the rent stands among homes of the same layout close by. */
function Compare({ h, lang }: { h: CityHome; lang: Lang }) {
  const l = pick(lang)
  const { bins, lo, step, gap, n } = useMemo(() => {
    let reach = 2000 / METRES,
      near: CityHome[] = []
    while (near.length < 25 && reach < 5000) {
      near = world().homes.filter((o) => o.layout === h.layout && Math.hypot(o.x - h.x, o.y - h.y) < reach)
      reach *= 1.5
    }
    const per = near.map((o) => o.monthly / o.sqm).sort((a, b) => a - b),
      mid = per[per.length >> 1]!
    const rents = near.map((o) => o.monthly),
      lo = Math.min(...rents),
      step = Math.max(1000, (Math.max(...rents) - lo) / 14)
    const bins = Array.from({ length: 15 }, () => 0)
    rents.forEach((v) => bins[Math.floor((v - lo) / step)]!++)
    return { bins, lo, step, gap: Math.round((h.monthly / h.sqm / mid - 1) * 100), n: near.length }
  }, [h])
  const mine = Math.floor((h.monthly - lo) / step),
    top = Math.max(...bins)
  return (
    <Card title={l('比附近贵还是便宜', '周辺相場との比較', 'Against homes nearby')}>
      <p className="un-sum">
        {l('按每平米算，比附近的 ', '1㎡あたり、周辺の', 'Per ㎡, against ') + layouts[h.layout]}{' '}
        <b data-good={gap <= 0 ? '' : undefined}>
          {gap === 0
            ? l('一样', '同じ', 'the same')
            : gap < 0
              ? l('便宜 ', '', '') + -gap + '%' + l('', '安い', ' less')
              : l('贵 ', '', '') + gap + '%' + l('', '高い', ' more')}
        </b>
      </p>
      <div
        className="un-bins"
        role="img"
        aria-label={l(
          '附近 ' + n + ' 套的月租分布',
          '周辺' + n + '件の家賃分布',
          'Rents of ' + n + ' homes nearby',
        )}
      >
        {bins.map((v, i) => (
          <i key={i} data-on={i === mine ? '' : undefined} style={{ height: 6 + (v / top) * 74 + 'px' }}>
            {i === mine && <span>{l('这套', 'この部屋', 'This')}</span>}
          </i>
        ))}
      </div>
      <p className="un-axis">
        <span>{shortYen(lo, lang)}</span>
        <span>
          {l('附近 ' + n + ' 套同户型', '周辺の同じ間取り' + n + '件', n + ' of the same layout')}
        </span>
        <span>{shortYen(lo + step * 14, lang)}</span>
      </p>
    </Card>
  )
}
function Sun({ h, lang }: { h: CityHome; lang: Lang }) {
  const l = pick(lang),
    face = faces[h.face]!,
    turn = facingAngle(face) ?? 0,
    this_ = new Date().getMonth() + 1
  return (
    <Card title={l('几点有太阳', '日当たり', 'When the sun comes in')}>
      <div className="un-sun">
        <svg viewBox="0 0 120 120" role="img" aria-label={say(faceName[face], lang)}>
          <circle cx="60" cy="60" r="46" />
          <path
            d={`M60 60L${60 + 46 * Math.sin(((turn - 45) * Math.PI) / 180)} ${60 - 46 * Math.cos(((turn - 45) * Math.PI) / 180)}A46 46 0 0 1 ${60 + 46 * Math.sin(((turn + 45) * Math.PI) / 180)} ${60 - 46 * Math.cos(((turn + 45) * Math.PI) / 180)}Z`}
          />
          <text x="60" y="8">
            {l('北', '北', 'N')}
          </text>
          <text x="60" y="114">
            {l('南', '南', 'S')}
          </text>
          <text x="6" y="61">
            {l('西', '西', 'W')}
          </text>
          <text x="114" y="61">
            {l('东', '東', 'E')}
          </text>
          <rect x="53" y="53" width="14" height="14" rx="2" />
        </svg>
        <div className="un-hours">
          {[1, 3, 5, 7, 9, 11].map((m) => {
            const s = sunHours(face, m)
            return (
              <p key={m} data-now={this_ === m || this_ === m + 1 ? '' : undefined}>
                <span>
                  {m}
                  {l(' 月', '月', '/12')}
                </span>
                <em>
                  {s && (
                    <i
                      style={{
                        left: ((s.from - 4) / 16) * 100 + '%',
                        width: ((s.to - s.from) / 16) * 100 + '%',
                      }}
                    />
                  )}
                </em>
                <b>{s ? s.from + '–' + s.to : '–'}</b>
              </p>
            )
          })}
        </div>
      </div>
    </Card>
  )
}
function Plan({ h, lang }: { h: CityHome; lang: Lang }) {
  const f = floorOf(layouts[h.layout]!, h.sqm),
    top = f.balcony.h
  return (
    <svg className="un-plan" viewBox={`-0.15 -0.15 ${f.width + 0.3} ${f.depth + top + 0.3}`} role="img">
      {[...f.rooms, f.balcony].map((x, i) => (
        <g key={i}>
          <rect x={x.x} y={x.y + top} width={x.w} height={x.h} data-room={x.key} />
          <Label
            at={[x.x + x.w / 2, x.y + top + x.h / 2]}
            size={[x.w, x.h]}
            name={roomName(x.key, lang)}
            tall={f.depth + top}
          />
        </g>
      ))}
    </svg>
  )
}
/** A room's name, as large as the room allows, with its size when there is space for a second line. */
function Label({
  at,
  size: [w, h],
  name,
  tall,
}: {
  at: [number, number]
  size: [number, number]
  name: string
  tall: number
}) {
  const wide = [...name].reduce((n, c) => n + (c > '\u2e80' ? 1 : 0.58), 0),
    big = Math.min(tall / 21, (w * 0.88) / wide, h * 0.6),
    two = h > big * 3.4 && w * h > 4
  if (big < tall / 48) return null
  return (
    <text x={at[0]} y={at[1] + big * (two ? -0.2 : 0.36)} fontSize={big}>
      {name}
      {two && (
        <tspan x={at[0]} dy="1.3em">
          {Math.round(w * h * 10) / 10}㎡
        </tspan>
      )}
    </text>
  )
}
function TripBar({ t, name, lang }: { t: Trip; name: string; lang: Lang }) {
  const l = pick(lang),
    { lines } = world()
  return (
    <div className="cy-trip">
      <header>
        <span>{name}</span>
        <b>
          {t.minutes}
          {l(' 分钟', '分', ' min')}
        </b>
      </header>
      <div>
        {t.onFoot ? (
          <span className="cy-foot-part" style={{ flexGrow: 1 }}>
            <Footprints size={13} />
            {l('走过去', '徒歩', 'On foot')}
          </span>
        ) : (
          <>
            <span className="cy-foot-part" style={{ flexGrow: t.walk }}>
              <Footprints size={13} />
              {t.walk}
            </span>
            {t.legs.map((g, n) => (
              <span
                key={n}
                style={{ flexGrow: Math.max(3, g.minutes), background: lineColor(lines[g.line]!) }}
              >
                {lineLabel(g.line, lang)}
              </span>
            ))}
            {t.last > 0 && (
              <span className="cy-foot-part" style={{ flexGrow: t.last }}>
                <Footprints size={13} />
                {t.last}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  )
}
function Trips({ h, want, lang }: { h: CityHome; want: Want; lang: Lang }) {
  const l = pick(lang)
  const rows = useMemo(() => {
    const { stops } = world()
    const list = [
      ...want.dests,
      ...hubs
        .filter((n) => !want.dests.some((d) => d.name === n))
        .slice(0, Math.max(3, 6 - want.dests.length))
        .map((name) => {
          const s = stops.find((x) => x.ja === name)!
          return { name, lat: s.lat, lng: s.lng, max: 90, changes: 3 as const }
        }),
    ]
    return list.map((d) => {
      const w: Want = { ...nothing, dests: [d] }
      return { d, t: tripsOf(w, evaluate(w), h)[0]! }
    })
  }, [h, want])
  return (
    <Card title={l('坐车去哪儿要多久', '主な駅までの時間', 'Getting around')} className="un-wide">
      <div className="un-trips">
        {rows.map(({ d, t }) => (
          <TripBar key={d.name + d.lat} t={t} name={placeLabel(d, lang)} lang={lang} />
        ))}
      </div>
    </Card>
  )
}
function Around({
  places,
  nameOf,
  draw,
  lang,
  place,
  choose,
  seen,
  h,
}: {
  places: Place[]
  nameOf: (p: Place) => string
  draw: (p: Place) => string
  lang: Lang
  place: Place | undefined
  choose: (p: Place) => void
  seen: string[]
  h: CityHome
}) {
  const l = pick(lang)
  const groups = (['station', ...kinds] as const).map(
    (k) => [k, places.filter((p) => p.kind === k)] as const,
  )
  const must: Kind[] = ['store', 'market', 'drug', 'gym', 'hospital']
  void h
  return (
    <Card
      title={l('周围 500 米', '周辺500m', 'Within 500 m')}
      className="un-wide"
      aside={
        seen.length > 0 && (
          <span>{l('窗外看得见', '窓から見える：', 'From the window: ') + seen.join('·')}</span>
        )
      }
    >
      <div className="un-around">
        {groups
          .filter(([k, p]) => p.length || must.includes(k as Kind))
          .map(([k, p]) => (
            <div key={k}>
              <h3>
                <img src={signUrl(signOf(k, 0))} alt="" />
                {say(kindLook[k][0], lang)}
                <b>{p.length || l('没有', 'なし', 'None')}</b>
              </h3>
              {p.slice(0, 3).map((x) => (
                <button
                  type="button"
                  key={x.key}
                  aria-pressed={place?.key === x.key}
                  onClick={() => {
                    choose(x)
                    document
                      .querySelector('.un-model')
                      ?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
                  }}
                >
                  {(x.brand > 0 || x.stop !== undefined) && <img src={signUrl(draw(x))} alt="" />}
                  <span>{nameOf(x)}</span>
                  <em>{l(x.walk + ' 分', x.walk + '分', x.walk + ' min')}</em>
                </button>
              ))}
            </div>
          ))}
      </div>
    </Card>
  )
}
function Alike({ h, lang, want }: { h: CityHome; lang: Lang; want: Want }) {
  const l = pick(lang)
  const list = useMemo(
    () =>
      world()
        .homes.filter((o) => o.id !== h.id && Math.abs(o.layout - h.layout) < 2)
        .map((o) => ({
          o,
          d: Math.hypot(o.x - h.x, o.y - h.y) / 260 + Math.abs(o.monthly - h.monthly) / 9000,
        }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 6)
        .map((x) => x.o),
    [h],
  )
  return (
    <Card title={l('附近差不多的', '近くの似た部屋', 'Similar homes nearby')} className="un-wide">
      <div className="un-alike">
        {list.map((o) => (
          <button type="button" key={o.id} onClick={() => go('/unit?id=' + o.id + toHash(want))}>
            <img src={siteAsset(photosOf(o.id)[0]!.small)} alt="" loading="lazy" />
            <b>{shortYen(o.monthly, lang)}</b>
            <span>
              {layouts[o.layout]} · {o.sqm}㎡
            </span>
            <span>
              {stopName(o.stops[0]!.stop, lang)}{' '}
              {l(
                '走 ' + o.stops[0]!.walk + ' 分',
                '徒歩' + o.stops[0]!.walk + '分',
                o.stops[0]!.walk + ' min',
              )}
            </span>
          </button>
        ))}
      </div>
    </Card>
  )
}
