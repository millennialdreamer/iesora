import { useEffect, useMemo, useState } from 'react'
import {
  PanResponder,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import {
  localized,
  queryString,
  rankHomes,
  type AtlasBudget,
  type Property,
  type School,
  type Station,
} from '@iesora/shared'
import { Button, Ionicons, ui, useApp, useLoad, Wait } from './base'
import { AtlasBridge } from './AtlasBridge'
import { AtlasCosts, NativeAtlasCard } from './NativeAtlasCard'
import { NativeAtlasCompare } from './NativeAtlasCompare'
import { NativeAtlasFilters, type AtlasPanel, type RentalSearch } from './NativeAtlasFilters'
import { atlasLabels, green, line, muted, navy } from './NativeAtlasTexts'

export type AtlasView = 'map' | 'list' | 'full'
type AtlasProps = {
  current?: RentalSearch
  change: (next: RentalSearch) => void
  view: AtlasView
  setView: (mode: AtlasView) => void
  compare: string[]
  setCompare: (ids: string[]) => void
  showLanguage: () => void
}

export function AtlasTabs() {
  const { lang, t, navigate, user, login } = useApp()
  const a = atlasLabels(lang)
  const staff = !!user && user.role !== 'student'
  const tabs = [
    ['rentals', 'map-outline', a.rentals],
    ['schools', 'school-outline', t('schools')],
    staff
      ? (['manage', 'briefcase-outline', t('manage')] as const)
      : (['favorites', 'heart-outline', a.saved] as const),
    ['messages', 'chatbox-ellipses-outline', t('messages')],
    ['me', 'person-outline', a.account],
  ] as const
  return (
    <View style={s.tabs}>
      {tabs.map(([tab, icon, label]) => {
        const color = tab === 'rentals' ? green : muted
        return (
          <Pressable
            key={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === 'rentals' }}
            onPress={() => {
              if (tab === 'favorites') {
                if (!user) login()
                else navigate({ tab: 'me', sub: 'favorites' })
              } else navigate({ tab })
            }}
            style={s.tab}
          >
            <Ionicons name={icon} size={21} color={color} />
            <Text numberOfLines={1} style={{ color, fontSize: 10.5, fontWeight: '600' }}>
              {label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

export function NativeAtlas(props: AtlasProps) {
  const { t, navigate } = useApp()
  const { current, change } = props
  const catalog = useLoad('stations-schools', (api) =>
    Promise.all([api.all<School>('/schools'), api.all<Station>('/stations')]),
  )
  useEffect(() => {
    if (!catalog.data || current) return
    const school = catalog.data[0].find((x) => x.nameZh === '早稻田大学' || x.nameJa === '早稲田大学')
    change(
      school
        ? {
            filter: { schoolId: school.id, rentMax: 80000 },
            budget: { initialMax: 270000, campusMax: 20 },
          }
        : { filter: {}, budget: {} },
    )
  }, [catalog.data, current, change])

  if (!catalog.data || !current)
    return (
      <View style={ui.body}>
        <Button mode="link" icon="arrow-back" label={t('home')} action={() => navigate({ tab: 'home' })} />
        <Wait {...catalog} />
      </View>
    )
  const [schools, stations] = catalog.data
  const school = schools.find((p) => p.id === current.filter.schoolId)
  const station = stations.find((p) => p.id === current.filter.stationId)
  const safe =
    !school && (current.filter.schoolId || current.budget.campusMax !== undefined)
      ? {
          filter: { ...current.filter, schoolId: undefined },
          budget: { ...current.budget, campusMax: undefined },
        }
      : current
  return <AtlasResults {...props} current={safe} {...{ schools, stations, school, station }} />
}

type ResultsProps = AtlasProps & {
  current: RentalSearch
  schools: School[]
  stations: Station[]
  school?: School
  station?: Station
}
function AtlasResults({
  current,
  change,
  view,
  setView,
  compare,
  setCompare,
  showLanguage,
  schools,
  stations,
  school,
  station,
}: ResultsProps) {
  const { t, lang, navigate, toast, refresh } = useApp()
  const a = atlasLabels(lang)
  const { width, height, fontScale } = useWindowDimensions()
  const wide = width >= 780 || (width > height && width >= 630)
  const compact = height < 665 || fontScale > 1.18
  const { filter, budget, selected, mode = 'monthly' } = current
  const { initialMax, campusMax } = budget
  const [panel, setPanel] = useState<AtlasPanel>()
  const [fees, setFees] = useState<Property>()
  const [comparing, setComparing] = useState(false)
  const results = useLoad('search/' + queryString(filter), (api) => api.properties(filter))
  const ranked = useMemo(() => rankHomes(results.data || [], budget), [results.data, budget])
  const { fit, over, unknown, visible, nextMax, nextCount } = ranked
  const home = visible.find((p) => p.id === selected) || visible[0]
  const list = view === 'list'
  const full = view === 'full'
  const close = () => setPanel(undefined)
  const apply = (next: RentalSearch) => {
    close()
    const samePlace = (['q', 'area', 'schoolId', 'stationId'] as const).every(
      (k) => (next.filter[k] || '') === (filter[k] || ''),
    )
    change({ ...next, mode, selected: samePlace ? selected : undefined })
  }
  const area = (bounds: AtlasBudget['bounds']) => change({ ...current, budget: { ...budget, bounds } })
  const pin = (id: string) => {
    change({ ...current, selected: id })
    setView('map')
  }
  const toggle = (id: string) => {
    if (compare.includes(id)) {
      if (compare.length === 1) setComparing(false)
      setCompare(compare.filter((key) => key !== id))
    } else if (compare.length === 3) toast(a.limit)
    else setCompare([...compare, id])
  }
  const drag = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, { dx, dy }) =>
          (list ? dy > 9 : dy < -9) && Math.abs(dy) > Math.abs(dx),
        onPanResponderRelease: (_, { dy }) => {
          if (list && dy > 22) setView('map')
          if (!list && dy < -22) setView('list')
        },
      }),
    [list, setView],
  )
  const heading = [
    school && localized(school, lang),
    station && localized(station, lang),
    filter.q || filter.area,
  ]
    .filter(Boolean)
    .join(' · ')
  const short = (label: string, value?: number) =>
    label + (value === undefined ? ' · ' + t('any') : ' ≤ ' + a.money(value))
  const pills = [
    ['rentMax', short(a.monthly, filter.rentMax)],
    ['initialMax', short(a.initial, initialMax)],
    [
      'campusMax',
      a.campus + (campusMax === undefined ? ' · ' + t('any') : ' ≤ ' + campusMax + ' ' + a.min),
    ],
  ] as const
  const hasFilters =
    filter.layouts?.length ||
    filter.tags?.length ||
    filter.rentMin ||
    filter.area ||
    filter.walkMax ||
    filter.sizeMin ||
    filter.sizeMax ||
    budget.bounds ||
    (school && station)
  const bar = (
    <View style={s.bar}>
      <View style={[ui.between, { gap: 10 }]}>
        <View style={s.search}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('home')}
            onPress={() => navigate({ tab: 'home' })}
            style={s.back}
          >
            <Ionicons name="chevron-back" color={navy} size={20} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('searchHint')}
            onPress={() => setPanel('search')}
            style={s.input}
          >
            <Ionicons
              name={station && !school ? 'train-outline' : 'school-outline'}
              size={17}
              color={green}
            />
            <Text numberOfLines={1} style={[ui.flex, s.query, !heading && { color: muted, fontSize: 14 }]}>
              {heading || t('searchHint')}
            </Text>
            <Ionicons name="search-outline" size={18} color={navy} />
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('filter')}
          onPress={() => setPanel('filter')}
          style={s.filter}
        >
          <Ionicons name="options-outline" size={20} color={navy} />
          {!!hasFilters && <View style={s.dot} />}
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {pills.map(([key, label]) => (
          <Pressable
            key={key}
            accessibilityRole="button"
            onPress={() => setPanel(key === 'campusMax' && !school ? 'search' : key)}
            style={s.pill}
          >
            <Text
              numberOfLines={2}
              adjustsFontSizeToFit
              style={[s.pillText, (lang === 'en' || width < 350) && { fontSize: 10.5 }]}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  )
  const fitTitle = initialMax === undefined ? fit.length + ' ' + t('found') : a.fit(fit.length)
  const other = [over.length ? a.over(over.length) : '', unknown.length ? a.pending(unknown.length) : '']
    .filter(Boolean)
    .join(' · ')
  const next = nextMax !== undefined && initialMax !== undefined && over[0] && (
    <Pressable
      accessibilityRole="button"
      style={s.next}
      onPress={() => {
        change({ ...current, selected: over[0]?.id, budget: { ...budget, initialMax: nextMax } })
      }}
    >
      <Ionicons name="add" size={15} color={muted} />
      <Text numberOfLines={2} style={[s.nextCopy, ui.flex]}>
        {a.nextBudget((nextMax - initialMax).toLocaleString('en-US'), nextCount, over[0].title)}
      </Text>
      <Ionicons name="chevron-forward" size={14} color={muted} />
    </Pressable>
  )
  const card = (p: Property) => (
    <NativeAtlasCard
      p={p}
      ceiling={initialMax}
      stationId={station?.id}
      picked={compare.includes(p.id)}
      showCosts={() => setFees(p)}
      toggle={() => toggle(p.id)}
      pin={list ? () => pin(p.id) : undefined}
    />
  )
  const empty = !results.data ? (
    <Wait {...results} />
  ) : !home ? (
    <View style={ui.tight}>
      <Text style={ui.muted}>{t('noMatch')}</Text>
      {budget.bounds && <Button label={a.areaReset} mode="link" action={() => area(undefined)} />}
      <Button label={t('reset')} mode="soft" action={() => apply({ filter: {}, budget: {} })} />
    </View>
  ) : null
  const compareButton = compare.length > 0 && (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a.compare + ' ' + compare.length + '/3'}
      onPress={() => setComparing(true)}
      hitSlop={5}
      style={s.action}
    >
      <Ionicons name="git-compare-outline" size={14} color={green} />
      <Text style={s.link}>
        {!list && (width < 360 || (lang === 'en' && wide)) ? '' : a.compare + ' '}
        {compare.length}/3
      </Text>
    </Pressable>
  )
  const switchView = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={list ? a.map : t('list')}
      hitSlop={6}
      style={s.action}
      onPress={() => setView(list ? 'map' : 'list')}
    >
      <Ionicons name={list ? 'map-outline' : 'list-outline'} size={16} color={green} />
      <Text style={s.link}>{list ? a.map : t('list')}</Text>
    </Pressable>
  )
  const listView = list && (
    <View style={[ui.flex, { width: '100%', alignSelf: 'center', maxWidth: 790 }]}>
      <View {...drag.panHandlers} style={s.tools}>
        {switchView}
        {compareButton}
        <Pressable accessibilityRole="button" style={s.action} onPress={() => setPanel('sort')}>
          <Ionicons name="swap-vertical-outline" size={16} color={green} />
          <Text style={s.link}>{t('sort')}</Text>
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={s.rows}
        refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} />}
      >
        {budget.bounds && home && <Button label={a.areaReset} mode="soft" action={() => area(undefined)} />}
        {empty || (
          <>
            {school && <Text style={ui.muted}>{a.estimate}</Text>}
            {next}
            {(
              [
                ['fit', fitTitle, fit],
                ['over', a.over(over.length), over],
                ['unknown', a.pending(unknown.length), unknown],
              ] as const
            ).map(
              ([group, title, items]) =>
                items.length > 0 && (
                  <View key={group} style={s.section}>
                    <Text style={s.count}>{title}</Text>
                    {items.map((p) => (
                      <View key={p.id} style={[s.item, p.id === home?.id && s.active]}>
                        {card(p)}
                      </View>
                    ))}
                  </View>
                ),
            )}
          </>
        )}
      </ScrollView>
    </View>
  )
  const sheet = view === 'map' && (
    <View
      style={[s.sheet, wide ? s.side : s.bottom, !wide && compact && { maxHeight: '70%' }]}
      {...(!compact ? drag.panHandlers : {})}
    >
      <View {...(compact ? drag.panHandlers : {})}>
        <View style={s.handleRow}>
          <View style={s.leftTools}>
            {home && (
              <Pressable
                accessibilityRole="button"
                hitSlop={5}
                accessibilityLabel={(compare.includes(home.id) ? a.drop : a.add) + ' · ' + home.title}
                style={s.action}
                onPress={() => toggle(home.id)}
              >
                <Ionicons
                  name={compare.includes(home.id) ? 'checkmark-circle' : 'add-circle-outline'}
                  color={green}
                  size={14}
                />
                <Text style={s.link}>{compare.includes(home.id) ? a.drop : a.add}</Text>
              </Pressable>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('more')}
            style={s.handleHit}
            onPress={() => setView('list')}
          >
            <View style={s.handle} />
          </Pressable>
          <View style={s.rightTools}>
            {compareButton}
            {switchView}
          </View>
        </View>
        <Pressable accessibilityRole="button" onPress={() => setView('list')} style={s.countRow}>
          <Text style={s.count}>{results.data ? fitTitle : t('loading')}</Text>
          {!!other && (
            <Text numberOfLines={2} style={s.other}>
              {other}
            </Text>
          )}
        </Pressable>
      </View>
      <ScrollView
        style={{ flexShrink: 1 }}
        contentContainerStyle={{ paddingBottom: next ? 0 : 17 }}
        showsVerticalScrollIndicator={compact}
      >
        {empty || (home && card(home))}
        {next}
      </ScrollView>
    </View>
  )
  return (
    <View style={ui.flex}>
      {!full && bar}
      {list ? (
        listView
      ) : (
        <View style={[ui.flex, { backgroundColor: '#edf2ee' }, wide && { flexDirection: 'row' }]}>
          <View style={ui.flex}>
            <AtlasBridge
              properties={visible}
              school={school}
              station={station}
              selected={home?.id}
              budget={budget}
              mode={mode}
              expanded={full}
              onSelect={pin}
              onMode={(nextMode) => change({ ...current, mode: nextMode })}
              onExpand={() => setView(full ? 'map' : 'full')}
              onArea={area}
              onList={() => setView('list')}
            />
          </View>
          {!full && sheet}
        </View>
      )}
      {panel && (
        <NativeAtlasFilters {...{ current, panel, apply, close, schools, stations, showLanguage }} />
      )}
      {fees && <AtlasCosts p={fees} close={() => setFees(undefined)} />}
      {comparing && compare.length > 0 && (
        <NativeAtlasCompare
          ids={compare}
          school={school}
          ceiling={initialMax}
          remove={toggle}
          close={() => setComparing(false)}
        />
      )}
    </View>
  )
}

const s = StyleSheet.create({
  tabs: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderColor: line,
    minHeight: 64,
    backgroundColor: 'white',
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 61 },
  bar: {
    paddingHorizontal: 16,
    paddingTop: 13,
    paddingBottom: 8,
    gap: 11,
    borderBottomWidth: 1,
    borderColor: line,
  },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    height: 43,
    backgroundColor: '#eff4f2',
  },
  back: { width: 43, alignItems: 'center', justifyContent: 'center', height: 43 },
  input: { flex: 1, height: 43, flexDirection: 'row', alignItems: 'center', gap: 7, paddingRight: 13 },
  query: { fontWeight: '700', fontSize: 15.5, color: navy },
  filter: {
    width: 43,
    height: 43,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eff4f2',
    borderRadius: 12,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: green,
    position: 'absolute',
    top: 7,
    right: 7,
  },
  pill: {
    flex: 1,
    minHeight: 32,
    paddingHorizontal: 3,
    borderRadius: 9,
    backgroundColor: '#f4f9f8',
    borderWidth: 1,
    borderColor: '#c2dcd6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillText: { textAlign: 'center', color: green, fontSize: 12, fontWeight: '700' },
  sheet: { zIndex: 2, backgroundColor: 'white', paddingHorizontal: 16 },
  bottom: { maxHeight: '64%', borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  side: { width: '42%', minWidth: 330, maxWidth: 455, borderLeftWidth: 1, borderColor: line },
  handleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 26 },
  leftTools: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  handleHit: { width: 44, height: 25, justifyContent: 'center', alignItems: 'center' },
  handle: { width: 34, height: 4, borderRadius: 4, backgroundColor: '#d4dfdc' },
  rightTools: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 12 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 25 },
  link: { fontSize: 11, fontWeight: '600', color: green },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    justifyContent: 'space-between',
    minHeight: 38,
    paddingBottom: 10,
  },
  count: { fontWeight: '700', color: navy, fontSize: 17, lineHeight: 24 },
  other: { fontSize: 11.5, lineHeight: 15, color: '#806d66', textAlign: 'right', flexShrink: 1 },
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 3,
    borderColor: line,
    borderTopWidth: 1,
    minHeight: 48,
    marginTop: 12,
  },
  nextCopy: { color: muted, fontSize: 12.5, lineHeight: 18 },
  tools: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderColor: line,
  },
  rows: { gap: 15, padding: 16, paddingBottom: 32 },
  section: { gap: 12 },
  item: { paddingVertical: 13, borderTopColor: line, borderTopWidth: 1 },
  active: { borderTopColor: green, borderTopWidth: 2 },
})
