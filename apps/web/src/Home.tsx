import { siteAsset, SiteLink } from './sitePaths'
import { lazy, Suspense, useMemo, useState, type ComponentProps, type FormEvent } from 'react'
import {
  ArrowRight,
  ChevronRight,
  Clock3,
  Compass,
  Heart,
  Home as House,
  Search,
  TrainFront,
  Newspaper,
} from 'lucide-react'
import {
  guideSlugs,
  guides,
  countHomes,
  localized,
  nextSearch,
  schoolOf,
  stopOf,
  readBudget,
  readFilter,
  pick,
  type School,
  queryString,
  yen,
  type Property,
} from '@iesora/shared'
import { Loading, Section, useData, useShell, go } from './state'
import { atlasCopy } from './atlas/copy'
import { AreaGuide } from './Areas'
import { NewsBar } from './atlas/Plans'
import { useCover } from './atlas/Gallery'
import { Front } from './looks/Fronts'
import { SunTag } from './looks/Sun'
import { Belt } from './looks/Belt'

const HomeMap = lazy(() => import('./HomeMap'))
export function FavoriteButton({ p }: { p: Property }) {
  const { user, t, favoriteIds, toggleFavorite } = useShell()
  if (user && user.role !== 'student') return null
  const saved = favoriteIds.has(p.id)
  return (
    <button
      className={'heart icon' + (saved ? ' filled' : '')}
      onClick={() => void toggleFavorite(p)}
      aria-pressed={saved}
      aria-label={t(saved ? 'remove' : 'favorite') + ' · ' + p.title}
    >
      <Heart size={19} fill={saved ? 'currentColor' : 'none'} />
    </button>
  )
}
export function Tags({ p, limit }: { p: Property; limit?: number }) {
  const { t } = useShell()
  const order = [
    'noKeyMoney',
    'overseasScreening',
    'freeInternet',
    'noGuarantor',
    'nearStation',
    'studentOk',
  ]
  return (
    <div className="tags">
      {[...p.tags]
        .sort(
          (a, b) =>
            (order.includes(a) ? order.indexOf(a) : 30) - (order.includes(b) ? order.indexOf(b) : 30),
        )
        .slice(0, limit)
        .map((tag) => (
          <span className={'tag ' + tag} key={tag}>
            {t(tag)}
          </span>
        ))}
    </div>
  )
}
export function HomeCard({ p }: { p: Property }) {
  const { t, lang } = useShell()
  const cover = useCover(p)
  return (
    <article className="homecard">
      <SiteLink href={'/rent/' + p.id}>
        <div className="room">
          <img
            loading="lazy"
            src={cover.src}
            onError={cover.onError}
            alt={p.title}
            style={cover.plan ? { objectFit: 'contain' } : undefined}
          />
          {cover.sample && <small className="at-home-kind">{cover.label}</small>}
          <SunTag p={p} />
        </div>
        <div className="cardbody">
          <div className="cardprice">
            <strong>{yen(p.monthly)}</strong>
            <span>/ {t('month')}</span>
            <span className="management">
              {p.layout} · {p.sizeSqm} m²
            </span>
          </div>
          <h3>{p.title}</h3>
          <p className="small muted flex">
            <TrainFront size={14} />
            {stopOf(p, lang)} · {t('walk')} {p.walkMin} {t('minUnit')}
            <span className="dot" /> {schoolOf(p, lang)}
          </p>
          {p.trip && <Belt trip={p.trip} />}
          <p className="initial">
            {p.commute
              ? t('commute') + ' · ' + t('approx') + ' ' + p.commute.walkMin + ' ' + t('minUnit')
              : p.initialTotal != null
                ? t(p.unconfirmedCount ? 'partial' : 'initial') + ' ' + yen(p.initialTotal)
                : t('includeFee') + ' ' + yen(p.mgmtFee)}
          </p>
          <Tags p={p} limit={3} />
        </div>
      </SiteLink>
      <FavoriteButton p={p} />
    </article>
  )
}
export function Homes({ items }: { items: Property[] }) {
  return (
    <div className="cards">
      {items.map((p) => (
        <HomeCard p={p} key={p.id} />
      ))}
    </div>
  )
}
export function SearchForm({
  initial = '',
  onSearch,
}: {
  initial?: string
  onSearch: (term: string) => void
}) {
  const [q, setQ] = useState(initial)
  const { t, lang } = useShell()
  const search = (e: FormEvent) => {
    e.preventDefault()
    onSearch(q.trim())
  }
  return (
    <form className="search" onSubmit={search} role="search">
      <Search size={21} strokeWidth={2} />
      <input
        type="search"
        value={q}
        aria-label={t('searchHint')}
        placeholder={atlasCopy(lang).l('学校、车站', '学校・駅', 'School, station')}
        onChange={(e) => setQ(e.target.value)}
      />
      <button className="btn orange" type="submit">
        {t('search')}
      </button>
    </form>
  )
}

function HomeGuide(props: Omit<ComponentProps<typeof AreaGuide>, 'schools'>) {
  const all = useData('all-schools', (api) => api.all<School>('/schools?limit=50'))
  const homes = useData('all-homes', (api) => api.all<Property>('/properties?mode=all&limit=50'))
  if (!all.data) return null
  return (
    <AreaGuide
      {...props}
      schools={all.data}
      count={
        homes.data &&
        ((patch) => {
          const params = nextSearch(new URLSearchParams(), patch)
          return countHomes(homes.data!, readFilter(params, all.data!), readBudget(params))
        })
      }
    />
  )
}
export function Home() {
  const { t, lang } = useShell()
  const resource = useData('home', (api) => api.properties({ sort: 'newest' }))
  const schools = useData('popular', (api) => api.get<{ items: School[] }>('/schools?limit=4'))

  const homes = useData('all-homes', (api) => api.all<Property>('/properties?mode=all&limit=50'))
  const all = useData('all-schools', (api) => api.all<School>('/schools?limit=50'))
  const [guiding, guide] = useState(false)
  const search = (q: string) => go('/rent?' + queryString({ q }))
  const feed = guides[lang]
  const l = pick(lang)
  return (
    <>
      <Front homes={homes.data} schools={all.data ?? []} />
      <section className="lk-more">
        <SearchForm onSearch={search} />
        <div className="front-popular">
          {schools.data?.items.map((s) => (
            <button key={s.id} onClick={() => go('/schools/' + s.id)}>
              {localized(s, lang)}
            </button>
          ))}
        </div>
        <button type="button" className="lk-help" onClick={() => guide(true)}>
          <Compass size={18} />
          {l('不知道住哪？答四个问题', '住む街に迷ったら、4つの質問', 'Not sure where? Four questions')}
        </button>
      </section>
      {guiding && (
        <HomeGuide
          apply={(patch) =>
            go(
              '/rent?' + queryString(Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== ''))),
            )
          }
          close={() => guide(false)}
        />
      )}
      {resource.data && <NewsBar rows={resource.data} open={(id) => go('/rent/' + id)} />}
      <Section
        title={t('fresh')}
        action={
          <SiteLink className="link" href="/rent?view=map">
            {t('more')}
            <ArrowRight size={17} />
          </SiteLink>
        }
      >
        {resource.data ? <Homes items={resource.data.slice(0, 4)} /> : <Loading {...resource} />}
      </Section>
      <Section title={l('在地图上看', '地図で見る', 'On the map')}>
        {homes.data ? (
          <Suspense fallback={<div className="front-map" />}>
            <HomeMap rows={homes.data} />
          </Suspense>
        ) : (
          <div className="front-map" />
        )}
      </Section>
      <section className="front-town">
        <img src={siteAsset('/photos/town-01.webp')} alt="" loading="lazy" />
        <div>
          <h2>{l('先选街区，再选房间', '部屋の前に、街を選ぶ', 'Choose the area first')}</h2>
          <p>
            {l(
              '告诉我们学校、预算和通学时间，给你三个合适的地方。',
              '学校・予算・通学時間から、合う街を3つ提案します。',
              'Tell us your school, budget and commute. We suggest three places that fit.',
            )}
          </p>
          <button type="button" className="btn" onClick={() => guide(true)}>
            {l('帮我选一带', '街を提案してもらう', 'Suggest areas')}
          </button>
        </div>
      </section>
      <div className="feedgrid">
        <Section title={t('news')}>
          <div className="stories">
            {feed.map(({ title }, i) => (
              <button className="story" key={title} onClick={() => go('/guide/' + guideSlugs[i])}>
                <img src={siteAsset('/photos/town-0' + (i + 2) + '-s.webp')} alt="" loading="lazy" />
                <b>{title}</b>
                <ChevronRight size={18} />
              </button>
            ))}
          </div>
        </Section>
        {homes.data && <WardRents rows={homes.data} />}
      </div>
    </>
  )
}
/** Which part of the city is cheaper: the middle rent of each ward, lowest first. */
function WardRents({ rows }: { rows: Property[] }) {
  const { lang } = useShell()
  const l = pick(lang)
  const wards = useMemo(() => {
    const by = new Map<string, number[]>()
    for (const p of rows) by.set(p.city, [...(by.get(p.city) ?? []), p.monthly])
    const all = [...by]
      .map(([city, rents]) => ({
        city,
        count: rents.length,
        rent: rents.sort((a, b) => a - b)[Math.floor((rents.length - 1) / 2)]!,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8)
    return all.sort((a, b) => a.rent - b.rent)
  }, [rows])
  const top = Math.max(...wards.map((w) => w.rent))
  if (wards.length < 3) return null
  return (
    <Section title={l('哪一带更便宜', '家賃が手頃なエリア', 'Where rent is lower')}>
      <div className="wards">
        {wards.map((w) => (
          <SiteLink key={w.city} href={'/rent?' + queryString({ view: 'map', area: w.city })}>
            <b>{w.city}</b>
            <i>
              <i style={{ width: (w.rent / top) * 100 + '%' }} />
            </i>
            <span>{yen(w.rent)}</span>
            <small>{l(w.count + ' 套', w.count + '件', w.count + ' homes')}</small>
          </SiteLink>
        ))}
      </div>
    </Section>
  )
}
export function Community() {
  const { t } = useShell()
  return (
    <div className="narrow">
      <h1>{t('community')}</h1>
      <p className="muted">{t('supportNote')}</p>
      <div className="stories">
        {(
          [
            ['ask', Newspaper],
            ['market', Clock3],
            ['roommate', House],
          ] as const
        ).map(([k, Icon], i) => (
          <div className="story" key={k}>
            <span className={'illustration art' + i}>
              <Icon size={25} />
            </span>
            <b>{t(k)}</b>
            <small>{t('coming')}</small>
          </div>
        ))}
      </div>
    </div>
  )
}
