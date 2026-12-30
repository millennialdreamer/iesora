import { SiteLink } from '../sitePaths'
import { tabStorage } from '../tabStorage'
import { useEffect, useRef, useState, lazy, Suspense, type PointerEvent } from 'react'
import {
  ChevronDown,
  ChevronRight,
  ArrowUpDown,
  List,
  Map as MapIcon,
  Plus,
  X,
  SlidersHorizontal,
} from 'lucide-react'
import {
  tags,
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
import { Loading, useShell, useData, go } from '../state'
import { atlasCopy, countLabel } from './copy'
import { atlasQuery, boxString, comparison, compareUrl, compareKey } from './query'
import { AtlasCard, FeesPreview } from './AtlasCard'
import { AtlasFilters } from './AtlasFilters'

const AtlasMap = lazy(() => import('./AtlasMap'))
const sorts = {
  recommended: 'recommended',
  rentAsc: 'cheapest',
  walkAsc: 'closest',
  newest: 'newest',
} as const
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
  const { lang, t, toast } = useShell()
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
    ? 'schoolId=' + encodeURIComponent(first.id) + '&rentMax=80000&initialMax=270000&campusMax=20'
    : ''
  useEffect(() => {
    if (bare && preset) go('/rent?' + preset, true)
  }, [bare, preset])
  const { params, budget, schoolId, stationId, url, change } = atlasQuery(preset || query, routeId)
  const school = schools.data?.find((s) => s.id === schoolId)
  const station = stations.data?.find((s) => s.id === stationId)
  const mode = params.get('price') === 'initial' ? 'initial' : 'monthly'
  const view = params.get('view')
  const list = view === 'list',
    expanded = view === 'full'
  const waiting = bare && !schools.data && !schools.error
  const result = useData(waiting ? 'waiting' : url, (api) =>
    waiting ? Promise.resolve(none) : api.all<Property>(url),
  )
  const homes = rankHomes(result.data || none, budget)
  const pick = params.get('pick')
  const current = homes.visible.find((p) => p.id === pick) || homes.visible[0]
  const [highlight, setHighlight] = useState<string>()
  const preview = homes.visible.some((p) => p.id === highlight) ? highlight : undefined
  const [fees, show] = useState<Property>()
  const [ids, setIds] = useState(() => comparison(tabStorage.getItem(compareKey)))
  const sheet = useRef<HTMLDivElement>(null)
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
  }, [url, budget.campusMax, budget.initialMax])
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
  const title = school ? localized(school, lang) : station ? localized(station, lang) : undefined
  const headline = title
    ? c.l(title + '周边', title + '周辺', 'Near ' + title)
    : params.get('q') || params.get('area') || c.all
  const frame = makeFrame(
    {
      properties: homes.visible,
      school,
      station,
      selected: preview ?? current?.id,
      budget,
      mode,
      expanded,
    },
    lang,
  )
  const applied = params.get('tags')?.split(',').filter(Boolean) || []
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
  const min = budget.campusMax
  const matchText =
    params.has('initialMax') || params.has('rentMax')
      ? countLabel(fit, lang) + ' ' + c.fits
      : countLabel(n, lang) + c.l('房源', 'の物件', ' available')
  const badges = (
    <div className="at-active-tags">
      {(routeId ? tags : tags.filter((k) => applied.includes(k))).map((k) => (
        <button
          type="button"
          key={k}
          aria-pressed={applied.includes(k)}
          onClick={() =>
            change({
              tags: (applied.includes(k) ? applied.filter((x) => x !== k) : [...applied, k]).join(','),
            })
          }
        >
          {t(k)}
          {applied.includes(k) && <X size={12} />}
        </button>
      ))}
    </div>
  )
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
          list={list}
        />
      )}
      {waiting || !result.data || !schools.data || !stations.data ? (
        <div className="at-loader">
          <Loading {...(schools.error ? schools : stations.error ? stations : result)} />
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
                          {t(name)}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={14} />
                  </label>
                </div>
                <div className="at-meta">
                  <span>
                    {min !== undefined
                      ? c.l(
                          '步行到校约 ' + min + ' 分钟内有 ',
                          '学校まで徒歩約' + min + '分以内 · ',
                          'Within ~' + min + ' min · ',
                        )
                      : ''}
                    {countLabel(n, lang)}
                  </span>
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
                {(routeId || applied.length > 0) && badges}
                {list && n > 0 && budget.bounds && (
                  <button type="button" className="at-plain" onClick={() => chooseArea()}>
                    {c.l('清除地图区域', 'エリア解除', 'Remove area filter')} <X size={14} />
                  </button>
                )}
                {!n ? (
                  <div className="at-no-homes">
                    <SlidersHorizontal />
                    <h3>{t('noMatch')}</h3>
                    {budget.bounds && (
                      <button className="at-plain" onClick={() => chooseArea()}>
                        {c.l('清除地图区域', 'エリア解除', 'Remove area filter')}
                      </button>
                    )}
                    {min !== undefined && (
                      <button className="at-plain" onClick={() => change({ campusMax: '' })}>
                        {c.l('不限到校时间', '通学時間の制限を解除', 'Any campus walk')}
                      </button>
                    )}
                    <button className="at-cta" onClick={() => go('/rent?view=map')}>
                      {t('reset')}
                    </button>
                  </div>
                ) : (
                  <>
                    {narrow && !list && current && (
                      <div className="at-single">
                        {renderCard(current)}
                        {bonus && (
                          <button type="button" className="at-bonus" onClick={relax}>
                            <Plus size={14} />
                            <span>{bonus}</span>
                            <ChevronRight size={16} />
                          </button>
                        )}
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
      {fees && <FeesPreview p={fees} close={() => show(undefined)} />}
    </div>
  )
}
