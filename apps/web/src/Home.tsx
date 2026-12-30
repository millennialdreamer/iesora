import { SiteLink } from './sitePaths'
import { useState, type FormEvent } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  Clock3,
  Heart,
  Home as House,
  MapPin,
  Map as MapIcon,
  Search,
  TrainFront,
  Wallet,
  Footprints,
  GraduationCap,
  Newspaper,
} from 'lucide-react'
import {
  guideSlugs,
  guides,
  localized,
  type School,
  queryString,
  roomArt,
  atlasArt,
  skyline,
  yen,
  type Property,
} from '@iesora/shared'
import { Loading, Section, useData, useShell, go } from './state'
import { atlasCopy } from './atlas/copy'

const skyUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(skyline())
const cache = new Map<number, string>()
export function roomUrl(art: number) {
  let result = cache.get(art)
  if (!result) {
    result = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(roomArt(art))
    cache.set(art, result)
  }
  return result
}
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
  const { t, api, lang } = useShell()
  const art = p.photos.length === 0 ? atlasArt(p) : undefined
  return (
    <article className="homecard">
      <SiteLink href={'/rent/' + p.id}>
        <div className="room">
          <img
            loading="lazy"
            src={
              art
                ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(art.svg)
                : api.asset(p.photos[0]!.thumbnailUrl || p.photos[0]!.url)
            }
            alt={p.title}
            style={art?.kind === 'plan' ? { objectFit: 'contain' } : undefined}
          />
          {art && <small className="at-home-kind">{atlasCopy(lang)[art.kind]}</small>}
          <span className="room-layout">
            {p.layout} · {p.sizeSqm} m²
          </span>
        </div>
        <div className="cardbody">
          <div className="cardtitle">
            <h3>{p.title}</h3>
            <span className="place">
              <TrainFront size={15} />
              {p.nearestStation}
            </span>
          </div>
          <p className="small muted flex">
            <Footprints size={14} />
            {t('walk')} {p.walkMin} {t('minUnit')}
            <span className="dot" /> {p.school}
          </p>
          <div className="cardprice">
            <strong>{yen(p.monthly)}</strong>
            <span>/ {t('month')}</span>
            <span className="management">
              {t('includeFee')} {yen(p.mgmtFee)}
            </span>
          </div>
          <p className="initial">
            {p.commute
              ? t('commute') + ' · ' + t('approx') + ' ' + p.commute.walkMin + ' ' + t('minUnit')
              : p.initialTotal != null
                ? t(p.unconfirmedCount ? 'partial' : 'initial') + ' ' + yen(p.initialTotal)
                : t('monthly') + ' ' + yen(p.monthly)}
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

export function Home() {
  const { t, lang } = useShell()
  const resource = useData('home', (api) => api.properties({ sort: 'newest' }))
  const schools = useData('popular', (api) => api.get<{ items: School[] }>('/schools?limit=4'))

  const search = (q: string) => go('/rent?' + queryString({ q }))
  const feed = guides[lang]
  const icons = [Wallet, GraduationCap, MapPin]
  return (
    <>
      <section className="hero">
        <img className="sky" src={skyUrl} alt="" />
        <div className="hero-content">
          <h1>{t('hero')}</h1>
          <div className="at-home-search">
            <SearchForm onSearch={search} />
            <SiteLink
              href="/rent"
              className="at-map-link"
              aria-label={atlasCopy(lang).find}
              title={atlasCopy(lang).find}
            >
              <MapIcon size={19} />
              <span>{atlasCopy(lang).find}</span>
            </SiteLink>
          </div>
          <div className="popular">
            <span>{t('popular')}</span>
            {schools.data?.items.map((s) => (
              <button key={s.id} onClick={() => go('/schools/' + s.id)}>
                {localized(s, lang)}
              </button>
            ))}
          </div>
        </div>
      </section>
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
      <div className="feedgrid">
        <Section title={t('news')}>
          <div className="stories">
            {feed.map(({ title }, i) => {
              const Icon = icons[i] || BookOpen
              return (
                <button className="story" key={title} onClick={() => go('/guide/' + guideSlugs[i])}>
                  <span className={'illustration art' + i}>
                    <Icon size={25} strokeWidth={1.75} />
                  </span>
                  <b>{title}</b>
                  <ChevronRight size={18} />
                </button>
              )
            })}
          </div>
        </Section>
        <Section title={t('activity')}>
          <div className="activity">
            {resource.data?.slice(4, 7).map((p) => (
              <SiteLink href={'/rent/' + p.id} key={p.id}>
                <span className="newicon">
                  <House size={17} />
                </span>
                <span>
                  <b>{p.title}</b>
                  <span className="muted small flex">
                    {p.school} · {p.layout} · {yen(p.monthly)}
                  </span>
                </span>
                <ArrowUpRight size={18} />
              </SiteLink>
            ))}
          </div>
        </Section>
      </div>
    </>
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
