import { useEffect, useMemo, useRef, useState } from 'react'
import { Animated, PanResponder, RefreshControl, StyleSheet, useWindowDimensions } from 'react-native'
import { Pressable, ScrollView, Text, View, useSkin } from './native'
import {
  boxString,
  countHomes,
  filterChips,
  localized,
  matchHomes,
  mergeSame,
  nextSearch,
  pick as choose,
  polyString,
  rankHomes,
  readBudget,
  readFilter,
  relaxations,
  relaxPatch,
  relaxText,
  understand,
  type NearPlace,
  type Patch,
  type Property,
  type School,
  type Station,
} from '@iesora/shared'
import { Button, Ionicons, ui, useApp, useLoad, Wait } from './base'
import { EmptyArt } from './looks/parts'
import { AtlasBridge } from './AtlasBridge'
import { AtlasCosts, NativeAtlasCard } from './NativeAtlasCard'
import { NativeAtlasCompare } from './NativeAtlasCompare'
import { NativeAtlasFilters, type AtlasPanel } from './NativeAtlasFilters'
import { Deck, HiddenBar, NewsBar, SaveSearch, Tool } from './NativePlans'
import { saveDevice, useDevice } from './device'
import { atlasLabels, green, line, muted, navy } from './NativeAtlasTexts'

export type AtlasView = 'map' | 'list' | 'full'
type AtlasProps = {
  /** The search as a query string, the same one the website keeps in its address. */
  current?: string
  change: (next: string) => void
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
        const color = tab === 'rentals' ? '--bar-on' : '--bar-muted'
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
  const { t, lang, navigate } = useApp()
  const { current, change } = props
  const catalog = useLoad('stations-schools', (api) =>
    Promise.all([api.all<School>('/schools?limit=50'), api.all<Station>('/stations?limit=50')]),
  )
  const said = new URLSearchParams(current ?? '').get('wish')
  useEffect(() => {
    if (!catalog.data) return
    const [schools, stations] = catalog.data
    // Whatever was typed on the home page is read here, once places are known.
    if (said !== null)
      change(nextSearch(new URLSearchParams(), understand(said, { schools, stations }, lang)).toString())
    else if (current === undefined) {
      const school = schools.find((x) => x.nameZh === '早稻田大学' || x.nameJa === '早稲田大学')
      change(school ? 'schoolId=' + school.id + '&rentMax=80000&initialMax=270000&tripMax=30' : '')
    }
  }, [catalog.data, current, said, change, lang])

  if (!catalog.data || current === undefined || said !== null)
    return (
      <View style={ui.body}>
        <Button
          mode="link"
          icon="arrow-back"
          label={t('home')}
          action={() => navigate({ tab: 'home', sub: 'guides' })}
        />
        <Wait {...catalog} />
      </View>
    )
  const [schools, stations] = catalog.data
  return <AtlasResults {...props} current={current} {...{ schools, stations }} />
}

const none: Property[] = []
const noPlaces: NearPlace[] = []
type ResultsProps = AtlasProps & { current: string; schools: School[]; stations: Station[] }
function AtlasResults({
  current,
  change: save,
  view,
  setView,
  compare,
  setCompare,
  showLanguage,
  schools,
  stations,
}: ResultsProps) {
  const { t, lang, navigate, toast, refresh, favorites } = useApp()
  const a = atlasLabels(lang),
    l = choose(lang)
  const device = useDevice()
  const { dark, look } = useSkin()
  const { width, height, fontScale } = useWindowDimensions()
  const wide = width >= 780 || (width > height && width >= 630)
  const compact = height < 665 || fontScale > 1.18
  const params = useMemo(() => new URLSearchParams(current), [current])
  const change = (patch: Patch) => save(nextSearch(params, patch).toString())
  const filter = useMemo(() => readFilter(params, schools), [params, schools])
  const budget = useMemo(() => readBudget(params), [params])
  const { initialMax } = budget
  const mode = params.get('price') === 'initial' ? 'initial' : 'monthly'
  const school = schools.find((p) => p.id === params.get('schoolId'))
  const target = filter.schools?.[0]
  const wanted = (params.get('stationId') ?? '').split(',').filter(Boolean)
  const station = stations.find((p) => p.id === wanted[0])
  const [panel, setPanel] = useState<AtlasPanel>()
  const [fees, setFees] = useState<Property>()
  const [comparing, setComparing] = useState(false)
  const [deck, deal] = useState(false)
  const [shops, showShops] = useState(false)
  // Every listing is loaded once and filtered here, so counts are live and nothing blinks while choosing.
  const results = useLoad('atlas-homes', (api) => api.all<Property>('/properties?mode=all&limit=50'))
  const rows = useMemo(
    () => (results.data ?? none).filter((p) => !device.hidden[p.id]),
    [results.data, device.hidden],
  )
  const onlySaved = !!params.get('saved')
  const pool = useMemo(
    () => (onlySaved ? rows.filter((p) => favorites.has(p.id)) : rows),
    [rows, onlySaved, favorites],
  )
  const ranked = useMemo(
    () => rankHomes(mergeSame(matchHomes(pool, filter)), budget),
    [pool, filter, budget],
  )
  const count = (patch: Patch) => {
    const next = nextSearch(params, patch)
    return countHomes(
      next.get('saved') ? rows.filter((p) => favorites.has(p.id)) : rows,
      readFilter(next, schools),
      readBudget(next),
    )
  }
  const { fit, over, unknown, visible, nextMax, nextCount } = ranked
  const home = visible.find((p) => p.id === params.get('pick')) || visible[0]
  const [closed, setClosed] = useState(() => new Set(Object.keys(device.hidden)))
  const lastHidden = results.data?.find(
    (p) =>
      p.id ===
      Object.keys(device.hidden)
        .filter((id) => !closed.has(id))
        .at(-1),
  )
  const hiddenHere = Object.keys(device.hidden).filter((id) =>
    results.data?.some((p) => p.id === id),
  ).length
  const focus = shops ? home?.id : undefined
  const near = useLoad('around/' + focus, (api) => (focus ? api.around(focus) : Promise.resolve(undefined)))
  const seen = useMemo(() => new Set(device.seen), [device.seen])
  const list = view === 'list'
  const full = view === 'full'
  const pin = (id: string) => {
    change({ pick: id })
    setView('map')
  }
  const toggle = (id: string) => {
    if (compare.includes(id)) {
      if (compare.length === 1) setComparing(false)
      setCompare(compare.filter((key) => key !== id))
    } else if (compare.length === 3) toast(a.limit)
    else setCompare([...compare, id])
  }
  // Sliding the card sideways moves to the next home, and the map follows.
  const [slide] = useState(() => new Animated.Value(0))
  const step = (by: number) => {
    const at = visible.findIndex((p) => p.id === home?.id),
      next = visible[at + by]
    if (!next) {
      Animated.spring(slide, { toValue: 0, useNativeDriver: false }).start()
      return
    }
    Animated.timing(slide, { toValue: -by * width, duration: 130, useNativeDriver: false }).start(() => {
      change({ pick: next.id })
      slide.setValue(by * width * 0.6)
      Animated.timing(slide, { toValue: 0, duration: 160, useNativeDriver: false }).start()
    })
  }
  const stepTo = useRef(step)
  useEffect(() => {
    stepTo.current = step
  })
  const across = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, { dx, dy }) =>
          Math.abs(dx) > 12 && Math.abs(dx) > 1.4 * Math.abs(dy),
        onPanResponderMove: (_, { dx }) => slide.setValue(dx),
        onPanResponderRelease: (_, { dx }) => {
          if (Math.abs(dx) > 55) stepTo.current(dx < 0 ? 1 : -1)
          else Animated.spring(slide, { toValue: 0, useNativeDriver: false }).start()
        },
        onPanResponderTerminate: () => slide.setValue(0),
      }),
    [slide],
  )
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
    target && (school ? localized(school, lang) : target.nameJa + l('站', '駅', '')),
    station &&
      localized(station, lang) +
        (wanted.length > 1
          ? l(
              ' 等 ' + wanted.length + ' 站',
              'ほか' + (wanted.length - 1) + '駅',
              ' +' + (wanted.length - 1),
            )
          : ''),
    filter.q || filter.area,
  ]
    .filter(Boolean)
    .join(' · ')
  const chips = filterChips(params, { schools, stations }, lang)
  const chip = (key: string) => chips.find((x) => x.key === key)?.label
  const short = (label: string, value?: number) =>
    label + (value === undefined ? ' · ' + t('any') : ' ≤ ' + a.money(value))
  const minutes = filter.tripMax ?? budget.campusMax
  const pills = [
    ['rentMax', short(a.monthly, filter.rentMax), filter.rentMax !== undefined],
    ['initialMax', short(a.initial, initialMax), initialMax !== undefined],
    [
      'trip',
      a.trip + (minutes === undefined ? ' · ' + t('any') : ' ≤ ' + minutes + ' ' + a.min),
      minutes !== undefined,
    ],
    ['who', a.who, !!params.get('need')],
    ['moveIn', chip('moveIn') ?? a.moveIn, !!filter.moveIn],
  ] as const
  const onBar = [
    'schoolId',
    'to',
    'q',
    'area',
    'rentMax',
    'initialMax',
    'tripMax',
    'campusMax',
    'moveIn',
    'need',
  ]
  const extra = chips.filter((x) => !onBar.includes(x.key) && !x.key.startsWith('stationId'))
  const sorts: Record<string, string> = {
    recommended: t('recommended'),
    rentAsc: t('cheapest'),
    ...(target ? { tripAsc: l('通学最快', '通学が速い順', 'Shortest commute') } : {}),
    walkAsc: t('closest'),
    yearAsc: l('住一年平均最省', '1年平均が安い順', 'Lowest one-year average'),
    newest: t('newest'),
  }
  const bar = (
    <View style={s.bar}>
      <View style={[ui.between, { gap: 10 }]}>
        <View style={s.search}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('home')}
            onPress={() => navigate({ tab: 'home', sub: 'guides' })}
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
            <Ionicons name={school ? 'school-outline' : 'train-outline'} size={17} color={green} />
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
          {extra.length > 0 && <View style={s.dot} />}
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, marginHorizontal: -16 }}
        contentContainerStyle={{ gap: 7, paddingHorizontal: 16 }}
      >
        {pills.map(([key, label, on]) => (
          <Pressable
            key={key}
            accessibilityRole="button"
            onPress={() => setPanel(key === 'trip' && !target ? 'search' : key)}
            style={[s.pill, on && s.pillOn]}
          >
            <Text numberOfLines={1} style={[s.pillText, on && { color: '--sun-ink' }]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      {extra.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, marginHorizontal: -16 }}
          contentContainerStyle={{ gap: 7, paddingHorizontal: 16 }}
        >
          {extra.map((x) => (
            <Pressable
              key={x.key}
              accessibilityRole="button"
              accessibilityLabel={l('去掉：', '外す：', 'Remove: ') + x.label}
              onPress={() => change(x.clear)}
              style={s.extra}
            >
              <Text style={s.extraText}>{x.label}</Text>
              <Ionicons name="close" size={13} color={muted} />
            </Pressable>
          ))}
        </ScrollView>
      )}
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
        change({ initialMax: nextMax, pick: over[0]?.id })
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
      wanted={wanted}
      picked={compare.includes(p.id)}
      showCosts={() => setFees(p)}
      toggle={() => toggle(p.id)}
      pin={list ? () => pin(p.id) : undefined}
    />
  )
  const ideas =
    results.data && visible.length < 4 ? relaxations(pool, params, schools, readBudget).slice(0, 4) : []
  const relaxed = ideas.length > 0 && (
    <View style={ui.tight}>
      <Text style={ui.h3}>
        {visible.length
          ? l('放宽一点，能多看几套', '条件を少し広げると', 'Loosen one thing to see more')
          : l('改一条就有房', '1つ変えると見つかります', 'Change one thing and homes appear')}
      </Text>
      {ideas.map((x) => {
        const text = relaxText(x, lang)
        return (
          <Pressable
            key={text.name}
            accessibilityRole="button"
            onPress={() => change(relaxPatch(x))}
            style={[ui.between, ui.line, { paddingTop: 9 }]}
          >
            <Text style={[ui.text, ui.flex]}>{text.name}</Text>
            <Text style={[ui.label, { color: green }]}>{text.more}</Text>
          </Pressable>
        )
      })}
    </View>
  )
  const tools = (
    <View style={s.plans}>
      <SaveSearch params={params} chips={chips} homes={fit} />
      {visible.length > 1 && (
        <Tool
          icon="albums-outline"
          label={l('一套一套看', '1件ずつ見る', 'One at a time')}
          press={() => deal(true)}
        />
      )}
    </View>
  )
  const undo = lastHidden && (
    <HiddenBar
      p={lastHidden}
      close={() => setClosed(new Set([...closed, ...Object.keys(device.hidden)]))}
    />
  )
  const empty = !results.data ? (
    <Wait {...results} />
  ) : !home ? (
    <View style={[ui.stack, { paddingVertical: 8 }]}>
      <EmptyArt />
      <Text style={[ui.muted, { textAlign: 'center' }]}>{t('noMatch')}</Text>
      {relaxed}
      {!list && <SaveSearch params={params} chips={chips} homes={fit} />}
      <Button label={t('reset')} mode="soft" action={() => save('')} />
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
        <NewsBar rows={results.data} />
        {tools}
        {undo}
        {empty || (
          <>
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
            {relaxed}
          </>
        )}
        {hiddenHere > 0 && (
          <Button
            mode="link"
            icon="eye-off-outline"
            label={l(
              '已隐藏 ' + hiddenHere + ' 套 · 全部恢复',
              '非表示 ' + hiddenHere + '件・すべて戻す',
              hiddenHere + ' hidden · Restore all',
            )}
            action={() => {
              saveDevice({ hidden: {} })
              setClosed(new Set())
            }}
          />
        )}
      </ScrollView>
    </View>
  )
  const sheet = view === 'map' && (
    <View
      style={[
        s.sheet,
        wide ? s.side : s.bottom,
        look === 'c' && s.printed,
        !wide && compact && { maxHeight: '70%' },
      ]}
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
        contentContainerStyle={{ paddingBottom: 14, overflow: 'hidden' }}
        showsVerticalScrollIndicator={compact}
      >
        {undo}
        {empty ||
          (home && (
            <Animated.View {...across.panHandlers} style={{ transform: [{ translateX: slide }] }}>
              {card(home)}
            </Animated.View>
          ))}
        {next}
        {home && tools}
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
              school={target}
              station={station}
              seen={seen}
              saved={favorites}
              poly={filter.poly}
              dark={dark}
              places={shops ? (near.data?.places ?? noPlaces) : undefined}
              onPlaces={showShops}
              onDraw={(poly) => change({ poly: poly ? polyString(poly) : '', box: '' })}
              selected={home?.id}
              budget={budget}
              mode={mode}
              expanded={full}
              onSelect={pin}
              onMode={(price) => change({ price, pick: home?.id })}
              onExpand={() => setView(full ? 'map' : 'full')}
              onArea={(bounds) => change({ box: boxString(bounds) })}
              onList={() => setView('list')}
            />
          </View>
          {!full && sheet}
        </View>
      )}
      {panel && (
        <NativeAtlasFilters
          {...{ params, panel, change, count, schools, stations, sorts, showLanguage }}
          reset={() => save('')}
          close={() => setPanel(undefined)}
        />
      )}
      {deck && <Deck homes={visible} close={() => deal(false)} />}
      {fees && <AtlasCosts p={fees} close={() => setFees(undefined)} />}
      {comparing && compare.length > 0 && (
        <NativeAtlasCompare
          ids={compare}
          school={school}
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
    minHeight: 64,
    backgroundColor: '--bar',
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
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 9,
    backgroundColor: '#f4f9f8',
    borderWidth: 1,
    borderColor: '#c2dcd6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillOn: { backgroundColor: '--sun', borderColor: '--sun-ink' },
  extra: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: '#f1f5f4',
  },
  extraText: { fontSize: 12, color: navy },
  plans: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  pillText: { textAlign: 'center', color: green, fontSize: 12, fontWeight: '700' },
  sheet: { zIndex: 2, backgroundColor: 'white', paddingHorizontal: 16 },
  bottom: { maxHeight: '64%', borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  printed: { borderTopWidth: 3, borderLeftWidth: 3, borderRightWidth: 3, borderColor: '--edge' },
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
  count: { fontFamily: 'display', fontWeight: '900', color: navy, fontSize: 17, lineHeight: 24 },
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
  active: { borderTopColor: '--sun', borderTopWidth: 4 },
})
