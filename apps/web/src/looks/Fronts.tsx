import { useMemo, useState, type ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import {
  countHomes,
  lineColor,
  lineName,
  localized,
  matchHomes,
  nextSearch,
  pick,
  queryString,
  railNet,
  railStop,
  readBudget,
  readFilter,
  yen,
  type Property,
  type School,
} from '@iesora/shared'
import { go, useShell } from '../state'
import { siteAsset, SiteLink } from '../sitePaths'
import { useCover } from '../atlas/Gallery'
import { useLook } from './look'
import { Choice, Roll } from './parts'
import { SunRoom, SunTag } from './Sun'

type Ask = {
  school?: School
  fields: { school: ReactNode; rent: ReactNode; trip: ReactNode }
  count?: number
  search: () => void
  rent: number
  trip: number
}
function useAsk(schools: School[], homes?: Property[]): Ask {
  const { lang } = useShell()
  const l = pick(lang)
  const [id, setSchool] = useState('')
  const [rent, setRent] = useState(80000)
  const [trip, setTrip] = useState(30)
  const school =
    schools.find((s) => s.id === id) ?? schools.find((s) => s.nameJa === '早稲田大学') ?? schools[0]
  const patch = { schoolId: school?.id ?? '', rentMax: String(rent), tripMax: String(trip) }
  const count = useMemo(() => {
    if (!homes || !school) return
    const params = nextSearch(new URLSearchParams(), patch)
    return countHomes(homes, readFilter(params, schools), readBudget(params)).fit
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homes, schools, school, rent, trip])
  return {
    school,
    rent,
    trip,
    count,
    search: () => go('/rent?' + queryString({ ...patch, view: 'map' })),
    fields: {
      school: (
        <Choice
          label={l('学校', '学校', 'School')}
          value={school?.id ?? ''}
          set={setSchool}
          options={schools.map((s) => [s.id, localized(s, lang)] as const)}
        />
      ),
      rent: (
        <Choice
          label={l('每月最多', '家賃の上限', 'Monthly limit')}
          value={rent}
          set={setRent}
          options={[50, 60, 70, 80, 90, 100, 120].map(
            (n) => [n * 1000, l(n / 10 + ' 万', n / 10 + '万円', '¥' + n + 'k')] as const,
          )}
        />
      ),
      trip: (
        <Choice
          label={l('到校最多', '通学時間', 'Longest commute')}
          value={trip}
          set={setTrip}
          options={[15, 20, 30, 40, 50, 60].map((n) => [n, l(n + ' 分钟', n + '分', n + ' min')] as const)}
        />
      ),
    },
  }
}
function Go({ ask, children }: { ask: Ask; children?: ReactNode }) {
  const { lang } = useShell()
  const l = pick(lang)
  return (
    <button type="submit" className="lk-go">
      {ask.count === undefined ? (
        l('找房', '探す', 'Search')
      ) : (
        <span>
          {l('看 ', '', 'See ')}
          <Roll n={ask.count} />
          {l(' 套', '件を見る', ' homes')}
        </span>
      )}
      {children}
    </button>
  )
}
const Form = ({ ask, className, children }: { ask: Ask; className: string; children: ReactNode }) => (
  <form
    className={className}
    onSubmit={(e) => {
      e.preventDefault()
      ask.search()
    }}
  >
    {children}
  </form>
)
export function Front({ homes, schools }: { homes?: Property[]; schools: School[] }) {
  const ask = useAsk(schools, homes)
  const look = useLook()
  const View = { a: FrontA, b: FrontB, c: FrontC, d: FrontD }[look]
  // The newest four are listed right below, so the first screen shows others.
  return <View ask={ask} homes={homes ?? []} />
}
type Props = { ask: Ask; homes: Property[] }
const hero = siteAsset('/photos/room-16.webp')
/** One home for each window direction, so the plans differ. */
const varied = (homes: Property[], n: number) => {
  const seen = new Set<string>(),
    out: Property[] = []
  for (const p of homes) {
    const key = (p.orientation ?? '') + (out.length >= 4 ? p.id : '')
    if (!seen.has(key)) out.push(p)
    seen.add(key)
    if (out.length === n) break
  }
  return out
}
function FrontA({ ask, homes }: Props) {
  const { lang } = useShell()
  const l = pick(lang)
  const { school, rent, trip } = ask.fields
  return (
    <section className="lk-front lk-a">
      <img className="lk-photo" src={hero} alt="" />
      <h1>
        {l('住进', '光の入る', 'Rooms')}
        <br />
        {l('有光的地方', '部屋に住む', 'with light')}
      </h1>
      <Form ask={ask} className="lk-say">
        {lang === 'zh' ? (
          <>
            <p>我在 {school} 上学</p>
            <p>每月 {rent} 以内</p>
            <p>{trip} 到学校</p>
          </>
        ) : lang === 'ja' ? (
          <>
            <p>{school} に通う</p>
            <p>家賃は {rent} まで</p>
            <p>学校まで {trip}</p>
          </>
        ) : (
          <>
            <p>I study at {school}</p>
            <p>up to {rent} a month</p>
            <p>within {trip} of campus</p>
          </>
        )}
        <Go ask={ask}>
          <ArrowRight size={17} />
        </Go>
      </Form>
      <div className="lk-strip">
        {varied(homes.slice(4), 4).map((p) => (
          <SiteLink key={p.id} href={'/rent/' + p.id}>
            <SunRoom orientation={p.orientation} plain />
            <span>
              {p.title}
              <b>{yen(p.monthly)}</b>
            </span>
          </SiteLink>
        ))}
      </div>
    </section>
  )
}
function Peek({ p }: { p: Property }) {
  const cover = useCover(p)
  return (
    <SiteLink href={'/rent/' + p.id}>
      <span>
        <img src={cover.src} onError={cover.onError} alt={p.title} />
        <SunTag p={p} />
      </span>
      <b>{yen(p.monthly)}</b>
      <small>{p.title}</small>
    </SiteLink>
  )
}
function FrontB({ ask, homes }: Props) {
  const { lang } = useShell()
  const l = pick(lang)
  return (
    <section className="lk-front lk-b">
      <img className="lk-photo" src={hero} alt="" />
      <div className="lk-in">
        <h1>
          {l('找一间，', '日の入る', 'Find a room')}
          <br />
          {l('有太阳的房', '部屋を探す', 'with sun in it')}
        </h1>
        <p>
          {l(
            (homes.length || '') + ' 套，每套都写着几点有太阳、几分钟到学校',
            '全' + (homes.length || '') + '件。日の入る時間と通学時間がわかります',
            (homes.length || '') + ' homes, each with its hours of sun and minutes to campus',
          )}
        </p>
        <Form ask={ask} className="lk-bar">
          <div>
            <small>{l('学校', '学校', 'School')}</small>
            {ask.fields.school}
          </div>
          <div>
            <small>{l('每月最多', '家賃の上限', 'Monthly')}</small>
            {ask.fields.rent}
          </div>
          <div>
            <small>{l('到学校', '通学', 'Commute')}</small>
            {ask.fields.trip}
          </div>
          <Go ask={ask} />
        </Form>
        <div className="lk-peeks">
          {varied(homes.slice(4), 4).map((p) => (
            <Peek key={p.id} p={p} />
          ))}
        </div>
      </div>
    </section>
  )
}
const scenes = [
  <g key="0">
    <circle cx="25" cy="42" r="9" fill="var(--pop)" />
    <path d="M14 58h22l-3 10H17z" fill="var(--edge)" />
  </g>,
  <path
    key="1"
    d="M10 24h30M16 24v18h8V24M29 24v14h8V24"
    stroke="var(--edge)"
    strokeWidth="3"
    fill="#2f6bff"
  />,
  <g key="2">
    <path d="M12 46h26v16H12z" fill="var(--edge)" />
    <circle cx="25" cy="34" r="8" fill="#fff6e0" />
  </g>,
  <path
    key="3"
    d="M25 66V42M25 46c-14-2-12-16-12-16s12 0 12 14c0-14 12-14 12-14s2 16-12 18"
    fill="#1a9b5a"
    stroke="var(--edge)"
    strokeWidth="2"
  />,
  <path key="4" d="M12 60q4-18 13-18t13 18zM15 46l2-10 6 6M35 46l-2-10-6 6" fill="var(--edge)" />,
  <g key="5" stroke="var(--edge)" strokeWidth="2.5">
    <path d="M12 30h26v34H12z" fill="#ffc91f" />
    <path d="M17 38h16M17 45h16M17 52h10" />
  </g>,
  <circle key="6" cx="25" cy="40" r="11" fill="#ffc91f" stroke="var(--edge)" strokeWidth="2.5" />,
  <path key="7" d="M10 62V48h30v14M10 54h30" fill="var(--pop)" stroke="var(--edge)" strokeWidth="2.5" />,
  <g key="8" fill="var(--edge)">
    <path d="M18 62V34l14-6v28" fill="none" stroke="var(--edge)" strokeWidth="3.5" />
    <circle cx="14" cy="62" r="5" />
    <circle cx="28" cy="56" r="5" />
  </g>,
]
function FrontC({ ask, homes }: Props) {
  const { lang } = useShell()
  const l = pick(lang)
  const rooms = useMemo(() => varied(homes, 9), [homes])
  const [on, look] = useState(0)
  const shown = rooms[on]
  return (
    <section className="lk-front lk-c">
      <div className="lk-in">
        <h1>
          {l('在东京，', '東京で、', 'In Tokyo,')}
          <br />
          {l('租一扇晴天', '晴れを借りる', 'rent a blue sky')}
        </h1>
        <Form ask={ask} className="lk-ticket">
          <span>
            {ask.fields.school}
            {ask.fields.rent}
            {ask.fields.trip}
          </span>
          <Go ask={ask} />
        </Form>
        {shown && (
          <SiteLink className="lk-behind" href={'/rent/' + shown.id}>
            <Behind p={shown} />
          </SiteLink>
        )}
      </div>
      <svg
        className="lk-house"
        viewBox="-6 -14 272 362"
        role="group"
        aria-label={l('点一扇窗', '窓を選ぶ', 'Pick a window')}
      >
        <path d="M10 40L130 -6L250 40V348H10Z" className="wall" />
        {rooms.map((p, i) => (
          <g
            key={p.id}
            role="button"
            tabIndex={0}
            aria-pressed={i === on}
            aria-label={p.title + ' · ' + yen(p.monthly)}
            className={'pane p' + (i % 4) + (i === on ? ' on' : '')}
            transform={`translate(${28 + (i % 3) * 74} ${52 + Math.floor(i / 3) * 96})`}
            onClick={() => (i === on ? go('/rent/' + p.id) : look(i))}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return
              e.preventDefault()
              if (i === on) go('/rent/' + p.id)
              else look(i)
            }}
          >
            <path d="M0 76V28a27.5 28 0 0 1 55 0V76Z" className="arch" />
            <g transform="translate(2 4)">{scenes[i]}</g>
            <path d="M-4 77h64" stroke="var(--edge)" strokeWidth="6" />
          </g>
        ))}
      </svg>
    </section>
  )
}
function Behind({ p }: { p: Property }) {
  const cover = useCover(p)
  return (
    <>
      <img src={cover.src} onError={cover.onError} alt="" />
      <span>
        <b>{yen(p.monthly)}</b>
        {p.title}
        <SunTag p={p} />
      </span>
    </>
  )
}
type Stop = { name: string; rent: number; minutes: number }
/** Direct lines to the school, with the lowest rent near each station on the way. */
function routes(homes: Property[], school: School) {
  const lines = new Map<string, Map<string, Stop>>()
  for (const p of matchHomes(homes, { schools: [school], mode: 'all' })) {
    const legs = p.trip?.rail?.legs
    if (!legs?.length || !p.trip) continue
    const last = legs[legs.length - 1]!
    if (legs.length > 1) continue
    const stops = lines.get(last.line) ?? new Map<string, Stop>()
    lines.set(last.line, stops)
    const old = stops.get(last.from)
    stops.set(last.from, {
      name: last.from,
      rent: Math.min(old?.rent ?? Infinity, p.monthly),
      minutes: Math.min(old?.minutes ?? Infinity, p.trip.minutes),
    })
  }
  return [...lines]
    .map(([line, stops]) => ({
      line,
      stops: [...stops.values()].sort((a, b) => a.minutes - b.minutes).slice(0, 5),
    }))
    .sort((a, b) => b.stops.length - a.stops.length)
    .slice(0, 3)
}
function FrontD({ ask, homes }: Props) {
  const { lang } = useShell()
  const l = pick(lang)
  const lines = useMemo(() => (ask.school ? routes(homes, ask.school) : []), [homes, ask.school])
  const { school, rent, trip } = ask.fields
  const stationName = (name: string) =>
    (lang === 'en' && railNet().stops.find((s) => s.ja === name)?.en) || name
  const near = (name: string) => {
    const s = railStop(name)
    return '/rent?' + queryString({ view: 'map', schoolId: ask.school?.id, q: s?.nameJa ?? name })
  }
  return (
    <section className="lk-front lk-d">
      <Form ask={ask} className="lk-board">
        <h1>
          {lang === 'zh' ? (
            <>
              从 {school} 出发，
              <br />
              月付 {rent}内，<span className="keep">{trip}内到校</span>
            </>
          ) : lang === 'ja' ? (
            <>
              {school} から
              <br />
              家賃 {rent}・<span className="keep">{trip}以内</span>
            </>
          ) : (
            <>
              From {school}
              <br />
              {rent} a month, {trip}
            </>
          )}
        </h1>
        <Go ask={ask}>
          <ArrowRight size={20} />
        </Go>
      </Form>
      <div className="lk-net">
        <b className="lk-origin">{ask.school && localized(ask.school, lang)}</b>
        <div>
          {lines.map(({ line, stops }) => (
            <div className="lk-line" key={line} style={{ color: lineColor(line) }}>
              <em>{lineName(line)}</em>
              {stops.map((s) => (
                <SiteLink key={s.name} href={near(s.name)}>
                  <span>{stationName(s.name)}</span>
                  <i />
                  <b>
                    {l(
                      +(s.rent / 10000).toFixed(1) + '万',
                      +(s.rent / 10000).toFixed(1) + '万',
                      '¥' + Math.round(s.rent / 1000) + 'k',
                    )}
                    <small>{l(s.minutes + ' 分', s.minutes + '分', s.minutes + ' min')}</small>
                  </b>
                </SiteLink>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
