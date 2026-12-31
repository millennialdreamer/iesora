import { OutsideSearch } from '../OutsideSearch'
import { appPath, SiteLink } from '../sitePaths'
import { tabStorage } from '../tabStorage'
import { useEffect, useMemo, useRef, useState, lazy, Suspense, type PointerEvent } from 'react'
import {
  ChevronDown,
  ChevronRight,
  ArrowUpDown,
  EyeOff,
  List,
  Map as MapIcon,
  Plus,
  X,
  SlidersHorizontal,
} from 'lucide-react'
import {
  countHomes,
  filterChips,
  matchHomes,
  mergeSame,
  polyString,
  readFilter,
  relaxations,
  relaxPatch,
  relaxText,
  localized,
  yen,
  rankHomes,
  makeFrame,
  deliverAtlasEvent,
  type Property,
  type School,
  type Station,
  type AtlasBounds,
} from '@iesora/shared'
import { Loading, remember, useShell, useData, go } from '../state'
import { useDark } from '../theme'
import { atlasCopy, countLabel } from './copy'
import {
  atlasQuery,
  boxString,
  comparison,
  compareUrl,
  compareKey,
  patched,
  readBudget,
  type Patch,
} from './query'
import { saveDevice, useDeviceStore } from '../device'
import { AtlasCard, FeesPreview, HiddenBar } from './AtlasCard'
import { CardStrip } from './CardStrip'
import { AtlasFilters } from './AtlasFilters'
import { Deck, DeckButton, NewsBar, SaveSearch } from './Plans'

const AtlasMap = lazy(() => import('./AtlasMap'))
const none: Property[] = []
function useNarrow() {
  const [narrow, set] = useState(() => window.matchMedia?.('(max-width: 760px)').matches ?? false)
  useEffect(() => {
    const query = window.matchMedia?.('(max-width: 760px)')
    if (!query) return
    const update = () => set(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return narrow
}
export default function AtlasPage({ query, schoolId: routeId }: { query: string; schoolId?: string }) {
  const { lang, t, toast, favoriteIds } = useShell()
  const device = useDeviceStore()
  const dark = useDark()
  const c = atlasCopy(lang)
  const narrow = useNarrow()
  const schools = useData('atlas-schools', (api) => api.all<School>('/schools?limit=50'))
  const stations = useData('atlas-stations', (api) => api.all<Station>('/stations?limit=50'))
  // Only seed the very first entry. Cleared filters have an explicit view=map, so they stay cleared.
  const bare = !routeId && !query
  const first = bare
    ? schools.data?.find((s) => s.nameJa === '早稲田大学' || s.nameZh === '早稻田大学')
    : undefined
  const preset = first
    ? 'schoolId=' + encodeURIComponent(first.id) + '&rentMax=80000&initialMax=270000&tripMax=30'
    : ''
  useEffect(() => {
    // A home tapped before this runs has already changed the address. Leave it alone.
    if (bare && preset && appPath(location.pathname) === '/rent' && !location.search)
      go('/rent?' + preset, true)
  }, [bare, preset])
  const { params, budget, schoolId, stationId, change } = atlasQuery(preset || query, routeId)
  const school = schools.data?.find((s) => s.id === schoolId)
  const station = stations.data?.find((s) => s.id === stationId?.split(',')[0])
  const mode = params.get('price') === 'initial' ? 'initial' : 'monthly'
  const view = params.get('view')
  const list = view === 'list',
    expanded = view === 'full'
  const waiting = bare && !schools.data && !schools.error
  // Every listing is loaded once and filtered here, so counts are live and nothing blinks while choosing.
  const result = useData('atlas-homes', (api) => api.all<Property>('/properties?mode=all&limit=50'))
  useEffect(() => remember(result.data ?? none), [result.data])
  const rows = useMemo(
    () => (result.data ?? none).filter((p) => !device.hidden[p.id]),
    [result.data, device.hidden],
  )
  const onlySaved = !!params.get('saved')
  const pool = useMemo(
    () => (onlySaved ? rows.filter((p) => favoriteIds.has(p.id)) : rows),
    [rows, onlySaved, favoriteIds],
  )
  const search = params.toString()
  const filter = useMemo(
    () => readFilter(new URLSearchParams(search), schools.data ?? [], routeId),
    [search, schools.data, routeId],
  )
  const matched = useMemo(() => mergeSame(matchHomes(pool, filter)), [pool, filter])
  const homes = rankHomes(matched, budget)
  const target = filter.schools?.[0]
  const count = (patch: Patch) => {
    const next = patched(params, patch, routeId)
    return countHomes(
      next.get('saved') ? rows.filter((p) => favoriteIds.has(p.id)) : rows,
      readFilter(next, schools.data ?? []),
      readBudget(next),
    )
  }
  const [closed, setClosed] = useState(() => new Set(Object.keys(device.hidden)))
  const lastHidden = result.data?.find(
    (p) =>
      p.id ===
      Object.keys(device.hidden)
        .filter((id) => !closed.has(id))
        .at(-1),
  )
  const hiddenHere = useMemo(
    () =>
      matchHomes(
        (result.data ?? none).filter((p) => device.hidden[p.id]),
        filter,
      ).length,
    [result.data, device.hidden, filter],
  )
  const pick = params.get('pick')
  const current = homes.visible.find((p) => p.id === pick) || homes.visible[0]
  const [highlight, setHighlight] = useState<string>()
  const preview = homes.visible.some((p) => p.id === highlight) ? highlight : undefined
  const [fees, show] = useState<Property>()
  const [deck, dealt] = useState(false)
  const [ids, setIds] = useState(() => comparison(tabStorage.getItem(compareKey)))
  const sheet = useRef<HTMLDivElement>(null)
  const filterKey = [...params].filter(([k]) => !['pick', 'view', 'price'].includes(k)).join('&')
  const top = useRef<number>(undefined)
  const swipe = useRef(false)
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    if (!e.isPrimary) return
    top.current = e.clientY
    swipe.current = false
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const end = (e: PointerEvent<HTMLButtonElement>) => {
    if (top.current === undefined) return
    const delta = e.clientY - top.current
    top.current = undefined
    if (Math.abs(delta) < 26) return
    swipe.current = true
    if ((delta < 0 && !list) || (delta > 0 && list)) change({ view: list ? 'map' : 'list' })
  }
  const select = (id: string) => {
    setHighlight(undefined)
    change({ pick: id, view: 'map' }, true)
    window.requestAnimationFrame(() => {
      const row = Array.from(sheet.current?.querySelectorAll<HTMLElement>('[data-card]') || []).find(
        (n) => n.dataset.card === id,
      )
      row?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
    })
  }
  useEffect(() => {
    if (sheet.current) sheet.current.scrollTop = 0
  }, [filterKey])
  useEffect(() => {
    if (!pick || !result.data) return
    const node = Array.from(sheet.current?.querySelectorAll<HTMLElement>('[data-card]') || []).find(
      (n) => n.dataset.card === pick,
    )
    node?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  }, [pick, result.data, list, expanded])
  useEffect(() => {
    if (!expanded) return
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') change({ view: 'map' }, true)
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [expanded, change])
  const chooseArea = (bounds?: AtlasBounds) => {
    setHighlight(undefined)
    change({ box: boxString(bounds) })
  }
  const save = (next: string[]) => {
    setIds(next)
    tabStorage.setItem(compareKey, next.join(','))
  }
  const toggle = (id: string) => {
    if (ids.includes(id)) save(ids.filter((v) => v !== id))
    else if (ids.length < 3) save([...ids, id])
    else toast(c.max3)
  }
  const title = school
    ? localized(school, lang)
    : station
      ? localized(station, lang)
      : target
        ? target.nameJa + c.l('站', '駅', '')
        : undefined
  const headline = title
    ? c.l(title + '周边', title + '周辺', 'Near ' + title)
    : params.get('q') || params.get('area') || c.all
  const [shops, showShops] = useState(false)
  const focus = shops ? current?.id : undefined
  const near = useData('around/' + focus, (api) => (focus ? api.around(focus) : Promise.resolve(undefined)))
  const frame = makeFrame(
    {
      properties: homes.visible,
      school: target as School | undefined,
      seen: new Set(device.seen),
      saved: favoriteIds,
      poly: filter.poly,
      dark,
      places: shops ? (near.data?.places ?? []) : undefined,
      station,
      selected: preview ?? current?.id,
      budget,
      mode,
      expanded,
    },
    lang,
  )
  const renderCard = (p: Property) => (
    <AtlasCard
      p={p}
      key={p.id}
      active={current?.id === p.id}
      preview={preview === p.id}
      ceiling={budget.initialMax}
      stationId={stationId}
      list={list}
      choose={() => select(p.id)}
      hover={setHighlight}
      compare={ids.includes(p.id)}
      add={() => toggle(p.id)}
      showFees={() => show(p)}
    />
  )
  const n = homes.visible.length,
    fit = homes.fit.length,
    extra = homes.over.length,
    unknown = homes.unknown.length
  const over = extra
    ? c.l('另 ' + extra + ' 套超出入住预算', '予算超過 ' + extra + '件', extra + ' over budget')
    : ''
  const extraCost =
    budget.initialMax !== undefined && homes.nextMax !== undefined
      ? homes.nextMax - budget.initialMax
      : undefined
  const next = homes.over[0]
  const bonus =
    next && extraCost !== undefined
      ? c.l(
          '入住预算加 ' +
            extraCost.toLocaleString('en-US') +
            ' 日元，可多选' +
            (homes.nextCount === 1 ? next.title : countLabel(homes.nextCount, lang)),
          '初期予算を' +
            yen(extraCost) +
            ' 増やすと' +
            (homes.nextCount === 1 ? next.title : 'さらに' + homes.nextCount + '件') +
            'も対象',
          'Add ' +
            yen(extraCost) +
            ' for ' +
            (homes.nextCount === 1 ? next.title : countLabel(homes.nextCount, lang)),
        )
      : undefined
  const relax = () => change({ initialMax: homes.nextMax, pick: next?.id })
  const matchText =
    params.has('initialMax') || params.has('rentMax')
      ? countLabel(fit, lang) + ' ' + c.fits
      : countLabel(n, lang) + c.l('房源', 'の物件', ' available')
  const chips = filterChips(
    params,
    { schools: schools.data ?? [], stations: stations.data ?? [] },
    lang,
    routeId,
  )
  // On a phone the top bar already names these.
  const onBar = ['schoolId', 'to', 'rentMax', 'initialMax', 'tripMax', 'campusMax', 'moveIn', 'need']
  const shownChips = narrow && !list ? chips.filter((x) => !onBar.includes(x.key)) : chips
  const badges = shownChips.length > 0 && (
    <div
      className="at-active-tags"
      role="group"
      aria-label={c.l('已选条件', '選択中の条件', 'Active filters')}
    >
      {shownChips.map((x) => (
        <button
          type="button"
          key={x.key}
          title={c.l('去掉这个条件', 'この条件を外す', 'Remove this filter')}
          aria-label={c.l('去掉：', '外す：', 'Remove: ') + x.label}
          onClick={() => change(x.clear)}
        >
          {x.label}
          <X size={12} />
        </button>
      ))}
    </div>
  )
  const ideas =
    result.data && n < 4
      ? relaxations(pool, patched(params, {}, routeId), schools.data ?? [], (q) => readBudget(q)).slice(
          0,
          4,
        )
      : []
  const relaxed = ideas.length > 0 && (
    <div className="at-relax">
      <h3>
        {n
          ? c.l('放宽一点，能多看几套', '条件を少し広げると', 'Loosen one thing to see more')
          : c.l('改一条就有房', '1つ変えると見つかります', 'Change one thing and homes appear')}
      </h3>
      {ideas.map((r) => {
        const text = relaxText(r, lang)
        return (
          <button type="button" key={text.name} onClick={() => change(relaxPatch(r))}>
            <span>{text.name}</span>
            <b>{text.more}</b>
          </button>
        )
      })}
    </div>
  )
  const sorts: Record<string, string> = {
    recommended: t('recommended'),
    rentAsc: t('cheapest'),
    ...(target ? { tripAsc: c.l('通学最快', '通学が速い順', 'Shortest commute') } : {}),
    walkAsc: t('closest'),
    yearAsc: c.l('住一年平均最省', '1年平均が安い順', 'Lowest one-year average'),
    newest: t('newest'),
  }
  return (
    <div className={'at-layout' + (list ? ' at-list' : '') + (expanded ? ' at-full' : '')}>
      {!expanded && (
        <AtlasFilters
          params={params}
          school={school}
          station={station}
          schools={schools.data || []}
          stations={stations.data || []}
          change={change}
          count={count}
          list={list}
        />
      )}
      {waiting || !result.data || !schools.data || !stations.data ? (
        <div className="at-loader">
          {schools.error || stations.error || result.error ? (
            <Loading {...(schools.error ? schools : stations.error ? stations : result)} />
          ) : (
            <div className="at-skeleton" role="status" aria-label={t('loading')}>
              {[0, 1, 2, 3].map((i) => (
                <div key={i}>
                  <i />
                  <span>
                    <i />
                    <i />
                    <i />
                  </span>
                </div>
              ))}
            </div>
          )}
          {(schools.error || stations.error || result.error) && (
            <button className="at-plain" onClick={() => go('/rent?view=map', true)}>
              {t('reset')}
            </button>
          )}
        </div>
      ) : (
        <div className="at-workspace">
          {!expanded && (
            <aside className="at-results" aria-label={t('list')}>
              <div className="at-scroll" ref={sheet}>
                <button
                  className="at-handle"
                  type="button"
                  aria-label={list ? c.map : c.sw}
                  onPointerDown={move}
                  onPointerUp={end}
                  onPointerCancel={() => {
                    top.current = undefined
                  }}
                  onClick={() => {
                    if (!swipe.current) change({ view: list ? 'map' : 'list' })
                    swipe.current = false
                  }}
                >
                  <i />
                </button>
                <div className="at-head">
                  <h1>{headline}</h1>
                  <button
                    type="button"
                    className="at-matches"
                    onClick={() => change({ view: list ? 'map' : 'list' })}
                  >
                    <b>{matchText}</b>
                    <span>{over || (unknown ? c.pending : '')}</span>
                    <ChevronDown size={15} />
                  </button>
                  <label className="at-sort">
                    <select
                      aria-label={t('sort')}
                      value={params.get('sort') || 'recommended'}
                      onChange={(e) => change({ sort: e.target.value })}
                    >
                      {Object.entries(sorts).map(([v, name]) => (
                        <option value={v} key={v}>
                          {name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={14} />
                  </label>
                </div>
                <div className="at-meta">
                  <span>{countLabel(n, lang)}</span>
                  {budget.initialMax !== undefined && (
                    <span>
                      {lang === 'en' ? ', ' : '，'}
                      <b>{countLabel(fit, lang)}</b>{' '}
                      {params.has('rentMax')
                        ? c.l('符合两项预算', 'が両方の予算内', 'within both budgets')
                        : c.fits}
                    </span>
                  )}
                  {unknown > 0 && (
                    <span>
                      {' '}
                      · {countLabel(unknown, lang)} {c.pending}
                    </span>
                  )}
                </div>
                {badges}
                {result.data && <NewsBar rows={result.data} open={(id) => go('/rent/' + id)} />}
                {(!narrow || list) && (
                  <div className="at-tools">
                    <SaveSearch params={params} schoolId={schoolId} chips={chips} homes={homes.fit} />
                    {n > 1 && <DeckButton open={() => dealt(true)} />}
                  </div>
                )}
                {lastHidden && (
                  <HiddenBar
                    p={lastHidden}
                    close={() => setClosed(new Set([...closed, ...Object.keys(device.hidden)]))}
                  />
                )}
                {!n ? (
                  <div className="at-no-homes">
                    <SlidersHorizontal />
                    <h3>{t('noMatch')}</h3>
                    {narrow && !list && (
                      <SaveSearch params={params} schoolId={schoolId} chips={chips} homes={homes.fit} />
                    )}
                    {relaxed}
                    <button
                      className={ideas.length ? 'at-plain' : 'at-cta'}
                      onClick={() => go('/rent?view=map')}
                    >
                      {t('reset')}
                    </button>
                  </div>
                ) : (
                  <>
                    {narrow && !list && current && (
                      <div className="at-single">
                        <CardStrip
                          homes={homes.visible}
                          current={current.id}
                          select={select}
                          render={renderCard}
                        />
                        {bonus && (
                          <button type="button" className="at-bonus" onClick={relax}>
                            <Plus size={14} />
                            <span>{bonus}</span>
                            <ChevronRight size={16} />
                          </button>
                        )}
                        <div className="at-tools">
                          <SaveSearch params={params} schoolId={schoolId} chips={chips} homes={homes.fit} />
                          {n > 1 && <DeckButton open={() => dealt(true)} />}
                        </div>
                      </div>
                    )}
                    {(!narrow || list) && (
                      <div className="at-records">
                        <div className="at-group">{homes.fit.map(renderCard)}</div>
                        {extra > 0 && (
                          <>
                            <div className="at-group-title">
                              <h2>{c.raise}</h2>
                              <span>{countLabel(extra, lang)}</span>
                              <small>{c.order}</small>
                            </div>
                            <div className="at-group">{homes.over.map(renderCard)}</div>
                            {bonus && (
                              <button type="button" className="at-bonus" onClick={relax}>
                                <Plus size={15} />
                                <span>{bonus}</span>
                                <ChevronRight size={15} />
                              </button>
                            )}
                          </>
                        )}
                        {unknown > 0 && (
                          <>
                            <div className="at-group-title">
                              <h2>{c.pending}</h2>
                              <span>{countLabel(unknown, lang)}</span>
                            </div>
                            <p className="at-unknown-note">{c.feeUnknown}</p>
                            <div className="at-group">{homes.unknown.map(renderCard)}</div>
                          </>
                        )}
                      </div>
                    )}
                  </>
                )}
                {n > 0 && (!narrow || list) && relaxed}
                {hiddenHere > 0 && (!narrow || list) && (
                  <button
                    type="button"
                    className="at-hidden-count"
                    onClick={() => {
                      saveDevice({ hidden: {} })
                      setClosed(new Set())
                    }}
                  >
                    <EyeOff size={14} />
                    {c.l(
                      '已隐藏 ' + hiddenHere + ' 套 · 全部恢复',
                      '非表示 ' + hiddenHere + '件・すべて戻す',
                      hiddenHere + ' hidden · Restore all',
                    )}
                  </button>
                )}
                {(!narrow || list || !n) && (
                  <OutsideSearch
                    city={school?.city ?? (station && homes.visible[0]?.city)}
                    max={Number(params.get('rentMax')) || undefined}
                  />
                )}
                <div className="at-aux">
                  {n > 0 && (
                    <button type="button" onClick={() => go('/rent?view=map')}>
                      {t('reset')}
                    </button>
                  )}
                  <SiteLink href="/rental-statement">{t('rentalStatement')}</SiteLink>
                  <SiteLink href="/agents">{t('agents')}</SiteLink>
                </div>
              </div>
              {ids.length > 0 && (
                <div className="at-tray">
                  <SiteLink href={compareUrl(ids, schoolId)}>
                    <ArrowUpDown size={16} />
                    {c.compareTitle} · {ids.length}/3 <ChevronRight size={14} />
                  </SiteLink>
                  <button type="button" onClick={() => save([])}>
                    {c.clear}
                  </button>
                </div>
              )}
              {list && (
                <button className="at-back-map" type="button" onClick={() => change({ view: 'map' })}>
                  <MapIcon size={16} />
                  {c.map}
                </button>
              )}
            </aside>
          )}
          {!list && (
            <div className="at-mapzone">
              <Suspense fallback={<Loading />}>
                <AtlasMap
                  frame={frame}
                  emit={(event) =>
                    deliverAtlasEvent(
                      event,
                      {
                        onSelect: select,
                        onArea: chooseArea,
                        onPlaces: showShops,
                        onDraw: (poly) => change({ poly: poly ? polyString(poly) : '', box: '' }),
                        onMode: (nextMode) => change({ price: nextMode }, true),
                        onExpand: () => change({ view: expanded ? 'map' : 'full' }, true),
                      },
                      frame,
                    )
                  }
                />
              </Suspense>
              {expanded && (
                <button className="at-back-map" type="button" onClick={() => change({ view: 'list' })}>
                  <List size={16} />
                  {countLabel(n, lang)} · {t('list')}
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {deck && <Deck homes={homes.visible} close={() => dealt(false)} />}
      {fees && <FeesPreview p={fees} close={() => show(undefined)} />}
    </div>
  )
}
