import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  GitCompareArrows,
  Heart,
  List,
  Map as MapIcon,
  MapPin,
  MapPinned,
  Navigation2,
  Search,
  SlidersHorizontal,
  Sun,
  TrainFront,
  X,
} from 'lucide-react'
import {
  selectMapHomes,
  mapSpotlight,
  filterSections,
  finderPreferences,
  filterSummary,
  tripLine,
  mapPins,
  primaryDestination,
  type SpotlightOrigin,
  type CostGroup,
  choosePin,
  discoverHomes,
  highlight,
  homeLine,
  houseTags,
  knownInitial,
  makeFrame,
  pick,
  preferenceCount,
  relatedHomes,
  priorSamples,
  recoverSamples,
  reviewAge,
  routeSummary,
  tripWaypoints,
  yen,
  type ArchivedFavorite,
  type AtlasEvent,
  type Catalog,
  type MapCamera,
  type OrderBy,
  type Preferences,
  type Property,
} from '@iesora/shared'
import { Dialog, Loading, go, remember, useData, useShell } from '../state'
import { saveDevice, useDeviceStore } from '../device'
import { SiteLink } from '../sitePaths'
import { tabStorage } from '../tabStorage'
import { Gallery } from '../atlas/Gallery'
import { PreviewArt } from '../atlas/AtlasCard'
import { compareKey, compareUrl } from '../atlas/query'
import { useDark } from '../theme'
import { useLook } from '../looks/look'
import { Filters, PinEditor, Places } from './Preferences'

const MapView = lazy(() => import('../atlas/AtlasMap'))
type Page = 'home' | 'explore' | 'favorites' | 'history'
type Props = { page: Page; query: string }
type Memory = {
  key: string
  group?: CostGroup
  custom?: SpotlightOrigin
  camera?: MapCamera
  id?: string
  mode?: 'monthly' | 'initial'
  only?: boolean
}
let memory: Memory = { key: '' }
const feed = new Map<
  Page,
  { query: string; limit: number; scroll: number; order: OrderBy; loose: boolean }
>()
const empty: Preferences = {}
const blank: string[] = []
export function Explore(props: Props) {
  const catalog = useData('v3-catalog', (a) => a.discover())
  return catalog.data ? (
    <Finder key={props.page + '?' + props.query} {...props} catalog={catalog.data} />
  ) : (
    <Loading {...catalog} />
  )
}
export function Save({ p }: { p: Property }) {
  const { user, lang, toggleFavorite, favoriteIds } = useShell(),
    l = pick(lang)
  if (user && user.role !== 'student') return null
  const on = favoriteIds.has(p.id)
  return (
    <button
      className="iv-heart"
      type="button"
      aria-pressed={on}
      aria-label={on ? l('取消收藏', '保存を解除', 'Unsave') : l('收藏', '保存', 'Save')}
      onClick={() => void toggleFavorite(p)}
    >
      <Heart fill={on ? 'currentColor' : 'none'} size={21} />
    </button>
  )
}
function FeatureCard({ p, f }: { p: Property; f: Preferences }) {
  const { lang, t } = useShell(),
    l = pick(lang),
    cost = knownInitial(p),
    href = '/rent/' + p.id
  return (
    <article className="iv-feature" data-card="">
      <div className="iv-photo">
        <Gallery p={p} href={href} />
        <Save p={p} />
      </div>
      <SiteLink className="iv-desc" href={href} aria-label={p.title + ' ' + yen(p.monthly)}>
        <div className="iv-title">
          <h2>{homeLine(p, lang)}</h2>
          <span>
            {p.layout} · <span style={{ whiteSpace: 'nowrap' }}>{p.sizeSqm} m²</span>
          </span>
        </div>
        <div className="iv-price">
          <strong>{yen(p.monthly)}</strong> {l('每月含管理费', '管理費込み／月', 'per month incl. fees')}
        </div>
        <p>
          {l('入住约 ', '初期費用目安 ', 'Move-in ')}
          {cost === undefined ? t('askAgent') : yen(cost)} <i /> {reviewAge(p, lang)}
        </p>
        <div className="iv-tags">
          {houseTags(p, lang).map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>
        <div className="iv-reason">
          <Sun size={16} />
          {highlight(p, f, lang)}
        </div>
      </SiteLink>
    </article>
  )
}
function Compact({
  p,
  f,
  active,
  select,
  compare,
  chosen,
  past,
}: {
  p: Property
  f: Preferences
  past?: boolean
  active?: boolean
  select?: () => void
  compare?: () => void
  chosen?: boolean
}) {
  const { lang, t } = useShell(),
    l = pick(lang),
    cost = knownInitial(p),
    href = '/rent/' + p.id
  return (
    <article className={'iv-small' + (active ? ' iv-active' : '')} data-card="">
      <SiteLink className="iv-image" href={href}>
        <PreviewArt p={p} />
      </SiteLink>
      <div className="iv-smtext">
        <SiteLink href={href}>
          <h3>{p.title}</h3>
          <small>
            {homeLine(p, lang)} · <span style={{ whiteSpace: 'nowrap' }}>{p.sizeSqm} m²</span>
          </small>
          <div>
            <strong>{yen(p.monthly)}</strong>
            <small> / {t('month')}</small>
          </div>
        </SiteLink>
        <small>
          {l('入住 ', '初期 ', 'Move-in ')}
          {cost === undefined ? t('askAgent') : yen(cost)}
        </small>
        {p.trip && (
          <small className="iv-trip">
            <TrainFront size={14} />
            {tripLine(p, f, lang) || highlight(p, f, lang)}
          </small>
        )}
      </div>
      <div className="iv-side">
        <Save p={p} />
        {select ? (
          <button
            className="iv-position"
            onClick={select}
            aria-label={l('定位', '地図で表示', 'Locate') + ' ' + p.title}
          >
            <MapPin size={18} />
          </button>
        ) : (
          <SiteLink
            className="iv-position"
            href={'/explore?focus=' + p.id + (past ? '&history=1' : '')}
            aria-label={l('定位', '地図で表示', 'Locate') + ' ' + p.title}
          >
            <MapPin size={18} />
          </SiteLink>
        )}
        {compare && (
          <button
            className="iv-position"
            aria-label={l('加入对比', '比較に追加', 'Compare') + ' ' + p.title}
            aria-pressed={chosen}
            onClick={compare}
          >
            {chosen ? <Check size={18} /> : <GitCompareArrows size={18} />}
          </button>
        )}
      </div>
    </article>
  )
}

function Finder({ catalog, page, query }: Props & { catalog: Catalog }) {
  const { lang, t, user, favoriteIds, toast } = useShell(),
    l = pick(lang)
  const device = useDeviceStore(),
    dark = useDark(),
    look = useLook()
  const params = new URLSearchParams(query)
  const campus = catalog.schools.find((s) => s.id === user?.schoolId)
  const [linked, setLinked] = useState(() =>
    page === 'explore' ? finderPreferences.safeParse(history.state?.iesoraCity).data : undefined,
  )
  const f = useMemo(
    () => linked ?? device.discovery ?? (campus ? { target: choosePin(campus, lang), commute: 30 } : empty),
    [linked, device.discovery, campus, lang],
  )
  const key = JSON.stringify([user?.id, f])
  const onMap = page === 'explore',
    home = page === 'home',
    saved = page === 'favorites',
    past = page === 'history'
  const focus = params.get('focus')
  const legacy = priorSamples([...favoriteIds, ...device.seen, ...(focus ? [focus] : [])])
  const old = useData('former/' + legacy.join(), (a) => recoverSamples(a, legacy))
  const accessible = useMemo(
    () => (old.data?.length ? [...catalog.homes, ...old.data] : catalog.homes),
    [catalog, old.data],
  )
  const focusHome = focus ? accessible.find((h) => h.id === focus) : undefined
  const cached = feed.get(page)?.query === key ? feed.get(page) : undefined
  const [order, sort] = useState<OrderBy>(cached?.order ?? 'smart')
  const [loose, other] = useState(cached?.loose ?? false)
  const [limit, more] = useState(cached?.limit ?? 15)
  const [panel, set] = useState<'places' | 'filters' | 'custom' | undefined>(
    params.has('filters') ? 'filters' : undefined,
  )
  const [point, pin] = useState<{ lat: number; lng: number }>()
  const [list, showList] = useState(false)
  const [showGroups, groupSheet] = useState(false)
  const [map, move] = useState<Memory>(() =>
    focusHome
      ? { key, id: focusHome.id, camera: { lat: focusHome.lat, lng: focusHome.lng, zoom: 16 } }
      : params.has('saved')
        ? { key, only: true }
        : memory.key === key
          ? memory
          : { key },
  )
  const only = onMap && map.only
  // Keep the current card under the user's finger when a heart changes.
  const [ranking] = useState(() => new Set(favoriteIds))
  const result = useMemo(
    () => discoverHomes(catalog.homes, f, ranking, home ? order : 'smart'),
    [catalog, f, ranking, home, order],
  )
  const liked = useMemo(
    () => relatedHomes([...favoriteIds], accessible, f.target),
    [accessible, favoriteIds, f.target],
  )
  const ids = device.compare ?? blank
  const compared = ids.filter((id) => catalog.homes.some((x) => x.id === id))
  const pool = useMemo(() => {
    if (past) return relatedHomes(device.seen, accessible, f.target)
    if (saved || only) return liked
    if (!onMap) return loose ? result.other : result.fit
    const priced = [...result.fit, ...result.other]
    const set = new Set(priced.map((x) => x.id))
    const extras = liked.filter((x) => !set.has(x.id))
    if (focusHome && !set.has(focusHome.id) && !favoriteIds.has(focusHome.id))
      extras.unshift(...relatedHomes([focusHome.id], accessible, f.target))
    return [...priced, ...extras]
  }, [accessible, saved, past, f, liked, only, result, onMap, loose, focusHome, favoriteIds, device.seen])
  const sections = useMemo(() => filterSections(catalog, lang), [catalog, lang])
  const notes = useMemo(() => filterSummary(sections, f, lang), [sections, f, lang])
  const custom = onMap && map.custom ? device.spotlight : undefined
  const spot = useMemo(
    () => (custom ? mapSpotlight(sections, custom, lang) : undefined),
    [custom, sections, lang],
  )
  const hasCaps = onMap && !only && !focus && !!(f.monthly || f.initial)
  const { homes, choices, choice, scope } = useMemo(
    () => selectMapHomes(pool, f, lang, { budget: hasCaps, group: map.group, custom }),
    [pool, f, lang, hasCaps, map.group, custom],
  )
  const selected = homes.find((p) => p.id === map.id) ?? homes[0]
  const school = custom?.target ?? (!only ? f.target : undefined)
  const pins = useMemo(() => mapPins(device.pins, only ? {} : f, school), [device.pins, only, f, school])
  const routePrefs = custom?.target ? custom : f
  const frame = useMemo(
    () =>
      onMap
        ? makeFrame(
            {
              explore: true,
              spotlight: spot,
              keepAll: only,
              properties: homes,
              selected: selected?.id,
              school: school
                ? { id: school.id, nameJa: school.name, lat: school.lat, lng: school.lng }
                : undefined,
              route: tripWaypoints(selected, school),
              pins,
              mode: map.mode ?? 'monthly',
              camera: map.camera,
              expanded: false,
              look,
              dark,
              saved: favoriteIds,
              budget: { initialMax: f.initial },
              monthlyMax: f.monthly,
            },
            lang,
          )
        : undefined,
    [
      onMap,
      only,
      homes,
      selected,
      school,
      pins,
      spot,
      map,
      look,
      dark,
      favoriteIds,
      f.initial,
      f.monthly,
      lang,
    ],
  )
  const camera = useRef(map.camera)
  const first = useRef(true)
  const scroll = useRef(0)
  const rail = useRef<HTMLDivElement>(null)
  const again = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!onMap) {
      const back = () => {
        scroll.current = window.scrollY
      }
      const id = requestAnimationFrame(() => {
        if (first.current && cached?.scroll) window.scrollTo(0, cached.scroll)
        first.current = false
      })
      window.addEventListener('scroll', back)
      return () => {
        cancelAnimationFrame(id)
        window.removeEventListener('scroll', back)
      }
    }
    return undefined
  }, [onMap])
  useEffect(() => {
    if (!onMap)
      return () => {
        feed.set(page, { query: key, scroll: scroll.current, limit, order, loose })
      }
    return undefined
  }, [onMap, page, key, limit, order, loose])
  useEffect(() => {
    const node = again.current
    if (!node || !globalThis.IntersectionObserver) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) more((n) => Math.min(n + 15, homes.length))
      },
      { rootMargin: '360px' },
    )
    io.observe(node)
    return () => io.disconnect()
  }, [homes.length, limit, list])
  useEffect(() => {
    remember(homes.slice(0, limit))
    if (selected) remember([selected])
  }, [homes, selected, limit])
  function close() {
    set(undefined)
  }
  function change(m: Memory) {
    camera.current = m.camera
    move(m)
    if (!focus && !params.has('saved')) memory = m
  }
  function apply(next: Preferences) {
    close()
    pin(undefined)
    other(false)
    more(15)
    saveDevice({ discovery: next })
    memory = { key: JSON.stringify([user?.id, next]) }
    change(memory)
    if (linked) setLinked(undefined)
    if (query || linked) go(onMap ? '/explore' : '/', true)
    rail.current?.scrollTo?.(0, 0)
  }
  function applySpot(next: Preferences) {
    saveDevice({ spotlight: next })
    close()
    change({
      ...map,
      custom: map.custom ?? { id: map.id, camera: camera.current, group: map.group },
      id: undefined,
      camera: undefined,
    })
    more(15)
    rail.current?.scrollTo?.(0, 0)
  }
  function priceView(mode: 'monthly' | 'initial') {
    if (!map.custom) {
      change({ ...map, mode, camera: camera.current })
      return
    }
    change({ ...map, ...map.custom, custom: undefined, mode })
    more(15)
    rail.current?.scrollTo?.(0, 0)
  }
  function atlas(event: AtlasEvent) {
    switch (event.action) {
      case 'mode':
        priceView(event.mode)
        break
      case 'custom':
        camera.current = event.camera ?? camera.current
        set('custom')
        break
      case 'select':
        change({ ...map, id: event.id, camera: camera.current })
        rail.current?.scrollTo?.(0, 0)
        break
      case 'camera':
        camera.current = { lat: event.lat, lng: event.lng, zoom: event.zoom }
        if (!focus && !params.has('saved')) memory = { ...map, camera: camera.current }
        break
      case 'pin':
        pin({ lat: event.lat, lng: event.lng })
        break
      case 'expand':
      case 'area':
        showList(true)
    }
  }
  function compare(p: Property) {
    if (compared.length >= 3 && !compared.includes(p.id)) {
      toast(l('最多对比三套', '比較は3件まで', 'Compare up to three'))
      return
    }
    const next = compared.includes(p.id) ? compared.filter((x) => x !== p.id) : [...compared, p.id]
    saveDevice({ compare: next })
    tabStorage.setItem(compareKey, next.join(','))
  }
  const active = preferenceCount(f)
  const searchLabel = l('搜索学校、车站、区域', '学校・駅・エリア', 'School, station or area')
  const search = (
    <div className="iv-search">
      <button className="iv-find" aria-label={searchLabel} onClick={() => set('places')}>
        <Search size={20} />
        <span>{notes.length ? notes.join(' · ') : searchLabel}</span>
      </button>
      <button
        className="iv-filter"
        onClick={() => set('filters')}
        aria-label={l('筛选', '絞り込み', 'Filters')}
      >
        <SlidersHorizontal size={20} />
        <span>{l('筛选', '絞り込み', 'Filters')}</span>
        {active > 0 && <i>{active}</i>}
      </button>
    </div>
  )
  const mode = (
    <div className="iv-sort">
      {(['smart', 'latest', 'select'] as const).map((k, i) => (
        <button
          key={k}
          aria-pressed={order === k}
          onClick={() => {
            sort(k)
            other(false)
            more(15)
          }}
        >
          {
            [l('为你推荐', 'おすすめ', 'For you'), l('最新', '新着', 'Latest'), l('精选', '厳選', 'Picks')][
              i
            ]
          }
        </button>
      ))}
    </div>
  )
  const tag = home ? (
    <div className="iv-intro">
      <div>
        <h1>{l('东京好房', '東京の住まい', 'Homes in Tokyo')}</h1>
        <span>
          {homes.length.toLocaleString()} {l('套', '件', 'homes')}
        </span>
      </div>
      {search}
    </div>
  ) : null
  const zero = (
    <div className="iv-zero">
      <MapPinned size={36} />
      <h2>
        {spot
          ? l('这个范围内没有符合的房源', 'この条件に合う物件がありません', 'No matches in this selection')
          : past
            ? l('还没有浏览记录', '閲覧履歴なし', 'No recent homes')
            : saved || only
              ? l('还没有在架收藏', '掲載中のお気に入りなし', 'No saved homes on the market')
              : l('没有完全符合的房源', '一致する物件なし', 'No exact matches')}
      </h2>
      {home && !!result.other.length && (
        <>
          <p>{highlight(result.other[0]!, f, lang)}</p>
          <button className="iv-primary" onClick={() => other(true)}>
            {l('看看接近预算的房子', '予算に近い物件', 'Show near misses')}
          </button>
        </>
      )}
      {spot ? (
        <button className="iv-more" onClick={() => set('custom')}>
          {l('更换高亮条件', '表示条件を変更', 'Change highlight')}
        </button>
      ) : saved || past || only ? (
        <SiteLink className="iv-more" href="/">
          {l('看看好房', '物件を見る', 'Browse rentals')} <ArrowRight size={17} />
        </SiteLink>
      ) : (
        <button onClick={() => set('filters')}>{l('调整筛选', '条件を変更', 'Edit filters')}</button>
      )}
    </div>
  )
  const moreButton = limit < homes.length && (
    <div className="iv-more-row" ref={again}>
      <button className="iv-more" onClick={() => more((n) => n + 15)}>
        {l('查看更多', 'もっと見る', 'Show more')}
      </button>
    </div>
  )
  const mapList = selected ? [selected, ...homes.slice(0, limit).filter((h) => h.id !== selected.id)] : []
  const dialogs = (
    <>
      {choices && showGroups && (
        <Dialog title={l('按预算分组', '予算別', 'Budget groups')} close={() => groupSheet(false)}>
          <div className="iv-picker">
            {choices.map((v) => (
              <button
                key={v.value ?? 'all'}
                type="button"
                className="iv-match iv-budget-item"
                disabled={!v.rows.length}
                aria-pressed={v.value === map.group}
                onClick={() => {
                  change({ key, group: v.value, mode: map.mode, custom: map.custom })
                  more(15)
                  groupSheet(false)
                  rail.current?.scrollTo?.(0, 0)
                }}
              >
                <i style={{ backgroundColor: v.color }} />
                <span>
                  {v.name}
                  <small>{v.detail}</small>
                </span>
                <b>{v.rows.length}</b>
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {panel === 'places' && <Places catalog={catalog} initial={f} apply={apply} close={close} />}
      {panel === 'filters' && <Filters initial={f} catalog={catalog} apply={apply} close={close} />}
      {panel === 'custom' && (
        <Filters
          initial={device.spotlight ?? empty}
          catalog={catalog}
          apply={applySpot}
          close={close}
          scope={scope}
        />
      )}
      {point && (
        <PinEditor
          point={point}
          close={() => pin(undefined)}
          choose={(target) => apply(primaryDestination(f, target))}
        />
      )}
    </>
  )
  if (onMap && frame)
    return (
      <section className={'iv-map' + (list ? ' iv-showlist' : '')}>
        <div className="iv-maphead">
          {search}
          <div className="iv-maprow">
            {focus ? (
              <SiteLink
                href={params.has('visit') ? '/me' : params.has('history') ? '/me/history' : '/me/favorites'}
              >
                <ArrowLeft size={17} />
                {t('back')}
              </SiteLink>
            ) : (
              <button
                aria-pressed={!!only}
                onClick={() =>
                  change({ key, mode: map.mode, only: !only, custom: map.custom ? {} : undefined })
                }
              >
                <Heart size={17} fill={only ? 'currentColor' : 'none'} />
                {only ? l('查看全部', 'すべて', 'Show all') : l('只看收藏', '保存のみ', 'Saved only')}
              </button>
            )}
            {choices ? (
              <button
                className="iv-budget-button"
                aria-label={l('按预算分组', '予算別', 'Budget groups')}
                onClick={() => groupSheet(true)}
              >
                {choice?.value
                  ? choice.name + ' ' + homes.length
                  : choices[1].rows.length.toLocaleString() +
                    l(' 套预算内', ' 件予算内', ' in budget')}{' '}
                ⌄
              </button>
            ) : (
              <small>
                {homes.length.toLocaleString()} {l('套', '件', 'homes')}
              </small>
            )}
            <button className="iv-list-toggle" onClick={() => showList(!list)}>
              {list ? <MapIcon size={17} /> : <List size={17} />}
              {list ? l('地图', '地図', 'Map') : t('list')}
            </button>
          </div>
        </div>
        <div className="iv-canvas">
          <Suspense fallback={<Loading />}>
            <MapView frame={frame} emit={atlas} />
          </Suspense>
        </div>
        <div className="iv-rail" ref={rail}>
          {spot && (
            <aside className="if-spot">
              <button type="button" onClick={() => set('custom')}>
                <Sun size={16} />
                <span>{spot.title}</span> · {homes.length.toLocaleString()}
              </button>
              <button
                type="button"
                aria-label={l('退出高亮', '絞り込みを解除', 'Exit highlight')}
                onClick={() => priceView(map.mode ?? 'monthly')}
              >
                <X size={17} />
              </button>
            </aside>
          )}
          {focus && !focusHome && (
            <p className="note">{l('该房源已不在架', '掲載終了', 'No longer listed')}</p>
          )}
          {mapList.length
            ? mapList.map((p, i) => (
                <div key={p.id}>
                  <Compact
                    p={p}
                    f={routePrefs}
                    active={i === 0}
                    select={() => {
                      change({ ...map, id: p.id, camera: { lat: p.lat, lng: p.lng, zoom: 16 } })
                      showList(false)
                      rail.current?.scrollTo?.(0, 0)
                    }}
                  />
                  {i === 0 && p.trip && (
                    <div className="iv-route">
                      <Navigation2 size={14} />
                      {l('路线示意', '経路の目安', 'Estimated route')} · {routeSummary(p, lang)}
                    </div>
                  )}
                </div>
              ))
            : zero}
          {moreButton}
        </div>
        {dialogs}
      </section>
    )
  return (
    <section className={'iv-layout' + (home ? '' : ' iv-collection')}>
      {tag}
      {home ? (
        <div className="iv-under">
          {mode}
          <SiteLink href="/explore" className="iv-more">
            <MapIcon size={17} />
            {l('地图找房', '地図で探す', 'Explore map')}
          </SiteLink>
        </div>
      ) : (
        <div className="iv-intro">
          <div>
            <SiteLink href="/me" aria-label={t('back')}>
              <ArrowLeft size={22} />
            </SiteLink>
            <h1>{saved ? t('favorites') : l('浏览记录', '閲覧履歴', 'History')}</h1>
            <span>{homes.length}</span>
          </div>
          {saved && (
            <SiteLink href="/explore?saved=1" className="iv-more">
              <MapIcon size={17} />
              {l('全部显示在地图', '地図に表示', 'Show all on map')}
            </SiteLink>
          )}
        </div>
      )}
      {home && active > 0 && (
        <div className="iv-tags iv-constraints">
          {[...notes, loose && l('接近预算', '予算付近', 'Near misses')].filter(Boolean).map((s, i) => (
            <span key={i}>{s}</span>
          ))}
          <button onClick={() => apply({})}>
            <X size={14} />
            {l('清空', 'クリア', 'Clear')}
          </button>
        </div>
      )}
      {homes.length ? (
        <div className={home ? 'iv-grid' : 'iv-compact'}>
          {homes
            .slice(0, limit)
            .map((p) =>
              home ? (
                <FeatureCard key={p.id} p={p} f={f} />
              ) : (
                <Compact
                  key={p.id}
                  p={p}
                  f={f}
                  past={past}
                  compare={() => compare(p)}
                  chosen={compared.includes(p.id)}
                />
              ),
            )}
        </div>
      ) : (
        zero
      )}
      {moreButton}
      {saved && user && <Archived />}
      {!home && !!compared.length && (
        <div className="iv-compare">
          <button onClick={() => saveDevice({ compare: [] })}>
            <X size={17} />
            {l('清空', 'クリア', 'Clear')}
          </button>
          <SiteLink
            className="iv-primary"
            href={compareUrl(compared, catalog.schools.find((s) => s.id === f.target?.id)?.id)}
          >
            {l('房源对比', '物件比較', 'Compare')} · {compared.length}
          </SiteLink>
        </div>
      )}
      {dialogs}
    </section>
  )
}
function Archived() {
  const { lang, api, toast, t } = useShell(),
    l = pick(lang)
  const result = useData('archived', (a) => a.get<{ items: ArchivedFavorite[] }>('/me/archived-favorites'))
  return (
    <div className="flow">
      {result.data?.items.map((p) => (
        <div className="head" key={p.propertyId}>
          <span>
            {l('已下架', '掲載終了', 'Off market')} · {p.createdAt.slice(0, 10)}{' '}
            {p.monthly ? yen(p.monthly) : ''}
          </span>
          <button
            className="iv-more"
            onClick={() =>
              api
                .favorite(p.propertyId, false)
                .then(() => result.reload())
                .catch(() => toast(t('error')))
            }
          >
            {l('移除', '削除', 'Remove')}
          </button>
        </div>
      ))}
      <SiteLink className="iv-more" href="/me/shortlist">
        {l('与家人共享清单', '家族と共有', 'Shared shortlists')} <ArrowRight size={15} />
      </SiteLink>
    </div>
  )
}
