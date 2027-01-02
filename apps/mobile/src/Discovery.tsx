import { useMemo, useRef, useState, type ComponentProps } from 'react'
import { FlatList, StyleSheet, RefreshControl } from 'react-native'
import { Sheet, Button, Ionicons, ui, useApp, useLoad, Wait } from './base'
import { View, Text, Pressable, useSkin } from './native'
import { saveDevice, useDevice } from './device'
import { NativeGallery, NativeAtlasPhoto } from './NativeAtlasPhoto'
import { DiscoveryFilters, PlaceSheet } from './DiscoveryFilters'
import { AtlasBridge } from './AtlasBridge'
import { NativeAtlasCompare } from './NativeAtlasCompare'
import {
  selectMapHomes,
  mapSpotlight,
  filterSections,
  filterSummary,
  tripLine,
  mapPins,
  primaryDestination,
  type SpotlightOrigin,
  type CostGroup,
  discoverHomes,
  reviewAge,
  highlight,
  homeLine,
  houseTags,
  knownInitial,
  preferenceCount,
  relatedHomes,
  priorSamples,
  recoverSamples,
  tripWaypoints,
  routeSummary,
  pick,
  yen,
  choosePin,
  type Property,
  type Catalog,
  type Preferences,
  type OrderBy,
  type MapCamera,
  type ArchivedFavorite,
} from '@iesora/shared'

type Icon = ComponentProps<typeof Ionicons>['name']
export function ActionIcon({
  icon,
  label,
  action,
  badge = 0,
  on = false,
}: {
  icon: Icon
  label: string
  action: () => void
  badge?: number
  on?: boolean
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={action}
      style={({ pressed }) => [s.round, on && { backgroundColor: '--tint' }, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name={icon} size={21} color={on ? '--link' : '--ink'} />
      {badge > 0 && (
        <View pointerEvents="none" style={s.badge}>
          <Text style={s.badgeText}>{badge}</Text>
        </View>
      )}
    </Pressable>
  )
}
function Save({ p, small = false }: { p: Property; small?: boolean }) {
  const { favorites, toggle, lang, user } = useApp(),
    l = pick(lang),
    saved = favorites.has(p.id)
  if (user && user.role !== 'student') return null
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: saved }}
      accessibilityLabel={
        (saved ? l('取消收藏', '保存を解除', 'Unsave') : l('收藏', '保存', 'Save')) + ' ' + p.title
      }
      onPress={() => toggle(p)}
      style={({ pressed }) => [
        s.save,
        small && { right: 0, top: 0, backgroundColor: 'transparent' },
        pressed && { transform: [{ scale: 0.93 }] },
      ]}
    >
      <Ionicons
        name={saved ? 'heart' : 'heart-outline'}
        size={23}
        color={saved ? 'rgb(229,75,89)' : 'rgb(23,53,44)'}
      />
    </Pressable>
  )
}
function FeedCard({ p, f }: { p: Property; f: Preferences }) {
  const { open, lang, t } = useApp(),
    l = pick(lang),
    initial = knownInitial(p)
  return (
    <View style={s.feature}>
      <View style={s.cover}>
        <NativeGallery p={p} large press={() => open(p)} />
        <Save p={p} />
      </View>
      <Pressable accessibilityRole="button" onPress={() => open(p)} style={s.caption}>
        <View style={ui.between}>
          <Text style={[s.station, ui.flex]} numberOfLines={1}>
            {homeLine(p, lang)}
          </Text>
          <Text style={s.meta}>
            {p.layout} · {p.sizeSqm}㎡
          </Text>
        </View>
        <View style={s.priceRow}>
          <Text style={s.money}>{yen(p.monthly)}</Text>
          <Text style={s.muted}>{l('每月含管理费', '月額・管理費込', '/mo incl. fees')}</Text>
        </View>
        <Text style={s.cost}>
          {l('入住约 ', '初期費用 ', 'Move-in ')}
          {initial === undefined ? t('askAgent') : yen(initial)}　·　{reviewAge(p, lang)}
        </Text>
        <View style={s.tags}>
          {houseTags(p, lang).map((tag) => (
            <Text key={tag} style={s.tag}>
              {tag}
            </Text>
          ))}
        </View>
        <View style={s.reason}>
          <Ionicons name="sunny-outline" color="--hot-text" size={17} />
          <Text style={[s.small, ui.flex]}>{highlight(p, f, lang)}</Text>
        </View>
      </Pressable>
    </View>
  )
}
export function CompactHouse({
  p,
  locate,
  compare,
  checked,
  saved = false,
  notes,
}: {
  p: Property
  locate?: () => void
  compare?: () => void
  checked?: boolean
  saved?: boolean
  notes?: string
}) {
  const { lang, open } = useApp(),
    l = pick(lang)
  return (
    <View style={s.compact}>
      <Pressable
        onPress={() => open(p)}
        accessibilityRole="button"
        accessibilityLabel={p.title}
        style={[s.line, ui.flex]}
      >
        <View style={s.thumb}>
          <NativeAtlasPhoto p={p} />
        </View>
        <View style={[ui.tight, ui.flex]}>
          <Text numberOfLines={1} style={s.compactName}>
            {p.title}
          </Text>
          <Text style={s.meta} numberOfLines={1}>
            {homeLine(p, lang)}
          </Text>
          <Text style={s.compactPrice}>
            {yen(p.monthly)} <Text style={s.muted}>· {p.sizeSqm}㎡</Text>
          </Text>
          {!!notes && (
            <Text style={s.small} numberOfLines={2}>
              {notes}
            </Text>
          )}
        </View>
      </Pressable>
      {compare && locate && (
        <View style={{ position: 'absolute', bottom: 12, left: 53 }}>
          <ActionIcon
            icon={checked ? 'checkmark-circle' : 'add-circle-outline'}
            label={l('对比', '比較', 'Compare') + ' ' + p.title}
            action={compare}
            on={checked}
          />
        </View>
      )}
      <View style={ui.tight}>
        {compare && saved && (
          <View style={{ height: 38, width: 42 }}>
            <Save p={p} small />
          </View>
        )}
        {locate && (
          <ActionIcon
            icon="locate-outline"
            label={l('定位', '地図で表示', 'Locate') + ' ' + p.title}
            action={locate}
          />
        )}
        {compare && !locate && (
          <ActionIcon
            icon={checked ? 'checkmark-circle' : 'add-circle-outline'}
            label={l('对比', '比較', 'Compare') + ' ' + p.title}
            action={compare}
            on={checked}
          />
        )}
        {saved && !compare && (
          <View style={{ height: 42, width: 42 }}>
            <Save p={p} small />
          </View>
        )}
      </View>
    </View>
  )
}

const empty: Preferences = {}
export type MapMemory = {
  group?: CostGroup
  custom?: SpotlightOrigin
  camera?: MapCamera
  selected?: string
  onlySaved?: boolean
  mode?: 'monthly' | 'initial'
  key?: string
}
export function Discovery({ memory }: { memory: { current: MapMemory } }) {
  const { user, route } = useApp()
  const fetcher = useLoad('discovery/' + (user?.id || 'guest'), (api) => api.discover())
  if (!fetcher.data)
    return (
      <View style={ui.body}>
        <Wait {...fetcher} />
      </View>
    )
  return (
    <Explorer
      catalog={fetcher.data}
      memory={memory}
      key={[route.tab, route.sub, route.id, user?.id].join('/')}
    />
  )
}
function Explorer({ catalog, memory }: { catalog: Catalog; memory: { current: MapMemory } }) {
  const { lang, route, navigate, favorites, user, t, api, toast, refresh } = useApp()
  const { dark } = useSkin(),
    l = pick(lang)
  const device = useDevice()
  const legacy = priorSamples([...favorites, ...device.seen, ...(route.id ? [route.id] : [])])
  const old = useLoad('former/' + legacy.join(), (a) => recoverSamples(a, legacy))
  const accessible = useMemo(
    () => (old.data?.length ? [...catalog.homes, ...old.data] : catalog.homes),
    [catalog, old.data],
  )
  const campus = catalog.schools.find((p) => p.id === user?.schoolId)
  const f = useMemo(
    () => device.discovery ?? (campus ? { target: choosePin(campus, lang), commute: 30 } : empty),
    [device.discovery, campus, lang],
  )
  const [order, sort] = useState<OrderBy>('smart')
  const onMap = route.tab === 'map',
    saved = route.sub === 'favorites',
    past = route.sub === 'history',
    home = route.tab === 'home'
  const [sheet, setSheet] = useState<'search' | 'filters' | 'custom' | undefined>(
    route.sub === 'preferences' ? 'filters' : undefined,
  )
  const [point, mark] = useState<{ lat: number; lng: number }>()
  const list = useRef<FlatList<Property>>(null)
  const [pending, reload] = useState(false)
  const [compare, showCompare] = useState(false)
  const [mapList, showList] = useState(false)
  const [showGroups, groupSheet] = useState(false)
  const query = JSON.stringify(f)
  const [mapState, changeMap] = useState<MapMemory>(() => {
    if (route.id) {
      const p = accessible.find((p) => p.id === route.id)
      return { selected: route.id, camera: p ? { lat: p.lat, lng: p.lng, zoom: 16 } : undefined }
    }
    return route.sub === 'saved' ? { onlySaved: true } : memory.current.key === query ? memory.current : {}
  })
  const [temporary, setTemporary] = useState(!!route.id)
  const [loose, showOther] = useState(false)
  const [removed, unlist] = useState<string[]>([])
  const archived = useLoad('archived/' + saved, async (a) =>
    saved && user?.role === 'student'
      ? (await a.get<{ items: ArchivedFavorite[] }>('/me/archived-favorites')).items
      : [],
  )
  const [ranking] = useState(() => new Set(favorites))
  const result = useMemo(
    () => discoverHomes(catalog.homes, f, ranking, home ? order : 'smart'),
    [catalog, f, ranking, order, home],
  )
  const liked = useMemo(
    () => relatedHomes([...favorites], accessible, f.target),
    [accessible, favorites, f.target],
  )
  const compared = useMemo(
    () => (device.compare ?? []).filter((id) => catalog.homes.some((x) => x.id === id)),
    [device.compare, catalog.homes],
  )
  const only = !!mapState.onlySaved
  const pool = useMemo(() => {
    if (past) return relatedHomes(device.seen, accessible, f.target)
    if (saved || (onMap && only)) return liked
    if (onMap) {
      const shown = [...result.fit, ...result.other]
      const found = new Set(shown.map((p) => p.id))
      const also = liked.filter((p) => !found.has(p.id))
      if (temporary && route.id && !found.has(route.id) && !favorites.has(route.id))
        also.push(...relatedHomes([route.id], accessible, f.target))
      return [...shown, ...also]
    }
    return loose ? result.other : result.fit
  }, [
    liked,
    accessible,
    result,
    onMap,
    only,
    past,
    saved,
    loose,
    catalog,
    temporary,
    device.seen,
    f.target,
    favorites,
    route.id,
  ])
  const sections = useMemo(() => filterSections(catalog, lang), [catalog, lang])
  const notes = useMemo(() => filterSummary(sections, f, lang), [sections, f, lang])
  const custom = onMap && mapState.custom ? device.spotlight : undefined
  const spot = useMemo(
    () => (custom ? mapSpotlight(sections, custom, lang) : undefined),
    [custom, sections, lang],
  )
  const hasCaps = onMap && !only && !temporary && !!(f.monthly || f.initial)
  const { homes, choices, choice, scope } = useMemo(
    () => selectMapHomes(pool, f, lang, { budget: hasCaps, group: mapState.group, custom }),
    [pool, f, lang, hasCaps, mapState.group, custom],
  )
  const selected = homes.find((p) => p.id === mapState.selected) ?? homes[0]
  const school = custom?.target ?? (!only ? f.target : undefined)
  const pins = useMemo(() => mapPins(device.pins, only ? {} : f, school), [device.pins, only, f, school])
  const routePrefs = custom?.target ? custom : f
  const originalCamera = useRef<MapCamera | undefined>(undefined)
  const goTop = () => list.current?.scrollToOffset({ offset: 0, animated: false })
  function setMap(next: MapMemory) {
    if (!temporary) memory.current = { ...next, key: query }
    changeMap(next)
  }
  function applySpot(next: Preferences) {
    saveDevice({ spotlight: next })
    const origin = mapState.custom ?? {
      group: mapState.group,
      camera: originalCamera.current ?? mapState.camera,
      id: mapState.selected,
    }
    setMap({ ...mapState, custom: origin, camera: undefined, selected: undefined })
    goTop()
  }
  function priceView(mode: 'monthly' | 'initial') {
    if (!mapState.custom) {
      setMap({ ...mapState, mode, camera: temporary ? mapState.camera : memory.current.camera })
      return
    }
    const { camera, id, group } = mapState.custom
    setMap({ ...mapState, custom: undefined, mode, camera, selected: id, group })
    goTop()
  }
  function apply(next: Preferences) {
    memory.current = {}
    saveDevice({ discovery: next })
    setTemporary(false)
    changeMap({})
    showOther(false)
    goTop()
    if (route.sub === 'preferences') navigate({ tab: 'home' })
  }
  function add(id: string) {
    if (compared.includes(id)) saveDevice({ compare: compared.filter((x) => x !== id) })
    else if (compared.length < 3) saveDevice({ compare: [...compared, id] })
    else toast(l('最多对比三套', '比較は3件まで', 'Compare up to three'))
  }
  const active = preferenceCount(f)
  const bar = (
    <View style={s.searchRow}>
      <Pressable
        style={[s.search, ui.flex]}
        accessibilityRole="button"
        accessibilityLabel={l('搜索学校、车站、区域', '学校・駅・エリア', 'Search school, station or area')}
        onPress={() => setSheet('search')}
      >
        <Ionicons name="search-outline" color="--link" size={21} />
        <Text style={[s.searchText, ui.flex]} numberOfLines={1}>
          {notes.join(' · ') || l('搜索学校、车站、区域', '学校・駅・エリア', 'School, station or area')}
        </Text>
      </Pressable>
      <ActionIcon
        icon="options-outline"
        badge={active}
        on={active > 0}
        label={l('筛选', '絞り込み', 'Filters')}
        action={() => setSheet('filters')}
      />
    </View>
  )
  const tabs = (
    <View style={s.tabs}>
      {(['smart', 'latest', 'select'] as const).map((key, i) => (
        <Pressable
          key={key}
          accessibilityRole="tab"
          accessibilityState={{ selected: key === order }}
          onPress={() => {
            sort(key)
            showOther(false)
            goTop()
          }}
          style={s.tab}
        >
          <Text style={[s.tabName, key === order && s.chosen]}>
            {
              [
                l('为你推荐', 'おすすめ', 'For you'),
                l('最新', '新着', 'Latest'),
                l('精选', '厳選', 'Picks'),
              ][i]
            }
          </Text>
          <View style={[s.underline, key === order && { backgroundColor: '--link' }]} />
        </Pressable>
      ))}
    </View>
  )
  const toggleSaved = () => {
    setTemporary(false)
    const next = { onlySaved: !only, mode: mapState.mode, custom: mapState.custom ? {} : undefined }
    changeMap(next)
    memory.current = { ...next, key: query }
  }
  const comparison = compared.length > 0 && (
    <Button
      mode={compared.length > 1 ? 'solid' : 'soft'}
      icon="git-compare-outline"
      label={l('对比 ', '比較 ', 'Compare ') + compared.length}
      action={() => showCompare(true)}
    />
  )
  const noData = spot ? (
    <View style={[ui.stack, { padding: 18 }]}>
      <Text style={ui.label}>
        {l('这个范围内没有符合的房源', 'この条件に合う物件がありません', 'No matches in this selection')}
      </Text>
      <Button
        mode="soft"
        label={l('更换高亮条件', '表示条件を変更', 'Change highlight')}
        action={() => setSheet('custom')}
      />
    </View>
  ) : (
    <View style={[ui.stack, { padding: 22 }]}>
      <Text style={ui.h3}>
        {saved || only
          ? l('还没有收藏在架房源', '掲載中のお気に入りはありません', 'No saved listings available')
          : past
            ? l('还没浏览过房源', '閲覧履歴なし', 'No history yet')
            : l('暂时没有符合的房源', '条件に合う部屋はありません', 'No exact matches')}
      </Text>
      {result.other[0] && !saved && !past && !only ? (
        <>
          <Text style={ui.text}>{highlight(result.other[0], f, lang)}</Text>
          <Button
            label={l('看看接近预算的房子', '予算に近い部屋を見る', 'Show alternatives')}
            action={() => {
              showOther(true)
              if (onMap) setMap({ selected: result.other[0]!.id })
            }}
          />
        </>
      ) : null}
      <Button
        mode="soft"
        label={
          saved || past || only
            ? l('去看好房', '部屋を探す', 'Explore')
            : l('调整筛选', '条件を変更', 'Change filters')
        }
        action={() =>
          only ? toggleSaved() : saved || past ? navigate({ tab: 'home' }) : setSheet('filters')
        }
      />
    </View>
  )
  const locate = (p: Property) => {
    if (onMap) {
      setMap({ ...mapState, selected: p.id, camera: { lat: p.lat, lng: p.lng, zoom: 16 } })
      showList(false)
    } else navigate({ tab: 'map', id: p.id, sub: past ? 'past' : 'focus' })
  }
  const head = home ? (
    <>
      {bar}
      {tabs}
    </>
  ) : saved || past ? (
    <View style={s.topLine}>
      <Button
        icon="chevron-back"
        label={l('我的', 'マイページ', 'Me')}
        mode="link"
        action={() => navigate({ tab: 'me' })}
      />
      <Text style={s.station}>{saved ? t('favorites') : l('浏览记录', '履歴', 'History')}</Text>
      {saved ? (
        <ActionIcon
          icon="map-outline"
          label={l('全部显示在地图', 'すべて地図に表示', 'Show all on map')}
          action={() => navigate({ tab: 'map', sub: 'saved' })}
        />
      ) : (
        <View style={{ width: 52 }} />
      )}
    </View>
  ) : (
    <>
      {bar}
      <View style={s.topLine}>
        <Button
          mode="link"
          icon={temporary ? 'arrow-back' : only ? 'heart' : 'heart-outline'}
          label={
            temporary
              ? l('返回', '戻る', 'Back')
              : only
                ? l('查看全部', 'すべて', 'Show all')
                : l('只看收藏', 'お気に入り', 'Saved only')
          }
          action={() =>
            temporary
              ? navigate({
                  tab: 'me',
                  sub: route.sub === 'focus' ? 'favorites' : route.sub === 'past' ? 'history' : undefined,
                })
              : toggleSaved()
          }
        />
        {choices ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={l('按预算分组', '予算別', 'Budget groups')}
            onPress={() => groupSheet(true)}
            style={[ui.row, { flex: 1, justifyContent: 'center', gap: 3, minHeight: 38 }]}
          >
            <Text style={[s.muted, { flexShrink: 1 }]} numberOfLines={1}>
              {choice?.value
                ? choice.name + ' ' + homes.length
                : choices[1].rows.length + l(' 套预算内', ' 件予算内', ' in budget')}
            </Text>
            <Ionicons name="chevron-down" size={14} color="--muted" />
          </Pressable>
        ) : (
          <Text style={s.muted}>{homes.length + l(' 套', ' 件', ' homes')}</Text>
        )}
        <Button
          mode="link"
          icon={mapList ? 'map-outline' : 'list-outline'}
          label={mapList ? l('地图', '地図', 'Map') : t('list')}
          action={() => showList(!mapList)}
        />
      </View>
    </>
  )
  const target = useMemo(
    () => (school ? { id: school.id, nameJa: school.name, lat: school.lat, lng: school.lng } : undefined),
    [school],
  )
  const way = useMemo(() => tripWaypoints(selected, school), [selected, school])
  const budget = useMemo(() => ({ initialMax: f.initial }), [f.initial])
  const footer = saved ? (
    <View style={[ui.stack, { margin: 18 }]}>
      {archived.data
        ?.filter((x) => !removed.includes(x.propertyId))
        .map((v) => (
          <View key={v.propertyId} style={ui.between}>
            <Text style={[ui.muted, ui.flex]}>
              {l('已下架', '掲載終了', 'Off market')} · {v.createdAt.slice(0, 10)}{' '}
              {v.monthly ? yen(v.monthly) : ''}
            </Text>
            <Button
              mode="link"
              label={l('移除', '削除', 'Remove')}
              action={() =>
                void api
                  .favorite(v.propertyId, false)
                  .then(() => unlist([...removed, v.propertyId]))
                  .catch(() => toast(t('error')))
              }
            />
          </View>
        ))}
      {user && (
        <Button
          mode="soft"
          label={l('共享清单与家人意见', 'リスト共有', 'Shared shortlists')}
          action={() => navigate({ tab: 'me', sub: 'shortlist' })}
        />
      )}
    </View>
  ) : null
  return (
    <View style={[ui.flex, s.shell]}>
      {head}
      {spot && mapList && (
        <View style={[ui.between, { backgroundColor: '--tint', paddingHorizontal: 15 }]}>
          <Pressable
            accessibilityRole="button"
            style={[ui.between, ui.flex, { justifyContent: 'flex-start', minHeight: 38 }]}
            onPress={() => {
              originalCamera.current = memory.current.camera
              setSheet('custom')
            }}
          >
            <Ionicons name="sunny-outline" color="--link" size={16} />
            <Text style={[ui.label, { flexShrink: 1, color: '--link' }]} numberOfLines={1}>
              {spot.title}
            </Text>
            <Text style={ui.muted}> · {homes.length.toLocaleString()}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={l('退出高亮', '絞り込みを解除', 'Exit highlight')}
            hitSlop={10}
            onPress={() => priceView(mapState.mode ?? 'monthly')}
          >
            <Ionicons name="close" color="--link" size={20} />
          </Pressable>
        </View>
      )}
      {onMap && !mapList ? (
        <>
          <View style={ui.flex}>
            <AtlasBridge
              explore
              keepAll={only}
              properties={homes}
              school={target}
              spotlight={spot}
              onCustom={(camera) => {
                originalCamera.current = camera
                setSheet('custom')
              }}
              selected={selected?.id}
              mode={mapState.mode ?? 'monthly'}
              budget={budget}
              expanded={false}
              route={way}
              saved={favorites}
              dark={dark}
              pins={pins}
              camera={mapState.camera}
              monthlyMax={f.monthly}
              onCamera={(camera) => {
                if (!temporary) memory.current = { ...memory.current, camera, key: query }
              }}
              onPin={mark}
              onSelect={(id) =>
                setMap({
                  ...mapState,
                  selected: id,
                  camera: temporary ? mapState.camera : memory.current.camera,
                })
              }
              onMode={priceView}
              onExpand={() => showList(true)}
              onList={() => showList(true)}
              onArea={() => showList(true)}
            />
          </View>
          {selected ? (
            <View style={s.preview}>
              <CompactHouse
                p={selected}
                saved
                notes={
                  tripLine(selected, routePrefs, lang) ||
                  routeSummary(selected, lang) ||
                  highlight(selected, routePrefs, lang)
                }
              />
            </View>
          ) : (
            noData
          )}
        </>
      ) : (
        <FlatList
          ref={list}
          data={homes}
          keyExtractor={(p) => p.id}
          initialNumToRender={home ? 3 : 6}
          windowSize={5}
          maxToRenderPerBatch={4}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={pending}
              onRefresh={() => {
                reload(true)
                void api
                  .discover(true)
                  .then(refresh)
                  .catch(() => toast(t('error')))
                  .finally(() => reload(false))
              }}
            />
          }
          contentContainerStyle={s.list}
          ListHeaderComponent={
            loose ? (
              <Button
                mode="soft"
                label={l('返回预算内', '予算内に戻る', 'Back to budget')}
                action={() => showOther(false)}
              />
            ) : undefined
          }
          ListEmptyComponent={noData}
          ListFooterComponent={footer}
          renderItem={({ item: p }) =>
            home ? (
              <FeedCard p={p} f={f} />
            ) : (
              <CompactHouse
                p={p}
                notes={tripLine(p, routePrefs, lang) || highlight(p, routePrefs, lang)}
                locate={() => locate(p)}
                compare={saved ? () => add(p.id) : undefined}
                checked={compared.includes(p.id)}
                saved
              />
            )
          }
        />
      )}
      {saved && (
        <View style={[s.actions, ui.between]}>
          <Text style={[ui.muted, ui.flex]}>
            {l('点 + 选择 2–3 套对比', '＋で2～3件を比較', 'Tap + to compare homes')}
          </Text>
          {comparison}
        </View>
      )}
      {showGroups && choices && (
        <Sheet title={l('按预算分组', '予算別', 'Budget groups')} close={() => groupSheet(false)}>
          {choices.map((v) => (
            <Pressable
              key={v.value ?? 'all'}
              accessibilityRole="button"
              accessibilityState={{ selected: v.value === mapState.group }}
              disabled={!v.rows.length}
              style={[ui.between, { opacity: v.rows.length ? 1 : 0.5, paddingVertical: 7 }]}
              onPress={() => {
                setMap({ group: v.value, mode: mapState.mode, custom: mapState.custom })
                groupSheet(false)
                if (mapList) goTop()
              }}
            >
              <View style={{ backgroundColor: v.color, width: 15, height: 15, borderRadius: 8 }} />
              <View style={[ui.flex, ui.tight]}>
                <Text style={ui.h3}>{v.name}</Text>
                <Text style={ui.muted}>{v.detail}</Text>
              </View>
              <Text style={ui.h3}>{v.rows.length}</Text>
              <Ionicons
                name={v.value === mapState.group ? 'checkmark' : 'chevron-forward'}
                size={19}
                color="--link"
              />
            </Pressable>
          ))}
        </Sheet>
      )}
      {sheet && (
        <DiscoveryFilters
          catalog={catalog}
          initial={sheet === 'custom' ? (device.spotlight ?? empty) : f}
          scope={sheet === 'custom' ? scope : undefined}
          close={() => {
            setSheet(undefined)
            if (route.sub === 'preferences') navigate({ tab: 'me' })
          }}
          done={sheet === 'custom' ? applySpot : apply}
          search={sheet === 'search'}
        />
      )}
      {point && (
        <PlaceSheet
          pin={point}
          close={() => mark(undefined)}
          done={(pin) => {
            saveDevice({ pins: [pin, ...(device.pins ?? [])] })
            apply(primaryDestination(f, pin))
          }}
        />
      )}
      {compare && (
        <NativeAtlasCompare
          ids={compared}
          close={() => showCompare(false)}
          school={catalog.schools.find((x) => x.id === f.target?.id)}
          remove={(id) => {
            add(id)
            if (compared.length <= 1) showCompare(false)
          }}
        />
      )}
    </View>
  )
}
const s = StyleSheet.create({
  shell: { backgroundColor: '--panel', width: '100%', alignSelf: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tabs: { flexDirection: 'row', gap: 25, paddingHorizontal: 20, alignItems: 'center' },
  tab: { alignItems: 'center', minHeight: 53, justifyContent: 'center', gap: 6, paddingTop: 5 },
  tabName: { fontSize: 15, fontWeight: '500', color: '--muted' },
  chosen: { color: '--ink', fontSize: 18, fontWeight: '800' },
  underline: { height: 3, width: 23, borderRadius: 5, backgroundColor: 'transparent' },
  badge: {
    position: 'absolute',
    right: -3,
    top: -2,
    borderRadius: 12,
    minWidth: 19,
    height: 19,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '--brand',
  },
  badgeText: { color: '--on', fontSize: 11, fontWeight: '700' },
  round: {
    height: 43,
    width: 43,
    borderRadius: 22,
    backgroundColor: '--paper',
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 8, gap: 10 },
  search: {
    borderRadius: 24,
    backgroundColor: '--paper',
    paddingHorizontal: 16,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchText: { fontSize: 15, color: '--sub' },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 8,
    gap: 8,
  },
  list: { alignSelf: 'center', width: '100%', maxWidth: 740, paddingHorizontal: 18, paddingBottom: 20 },
  feature: { paddingBottom: 23 },
  cover: {
    overflow: 'hidden',
    borderRadius: 20,
    width: '100%',
    aspectRatio: 1.38,
    maxHeight: 430,
    backgroundColor: '--paper',
  },
  save: {
    position: 'absolute',
    top: 11,
    right: 11,
    height: 40,
    width: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,.94)',
  },
  caption: { gap: 7, paddingTop: 14, paddingHorizontal: 2 },
  station: { fontWeight: '700', fontSize: 18, color: '--ink' },
  meta: { fontSize: 13, color: '--sub' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  money: {
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.7,
    color: '--link',
    fontVariant: ['tabular-nums'],
  },
  muted: { fontSize: 12, color: '--muted' },
  cost: { fontSize: 13, lineHeight: 18, color: '--sub' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2 },
  tag: {
    fontSize: 11.5,
    color: '--link',
    backgroundColor: '--paper',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    overflow: 'hidden',
  },
  reason: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  small: { color: '--sub', fontSize: 13, lineHeight: 19 },
  compact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '--line',
  },
  compactName: { fontSize: 15, fontWeight: '700', color: '--ink' },
  compactPrice: { fontSize: 17, fontWeight: '800', color: '--link' },
  thumb: { width: 94, height: 89, borderRadius: 13, overflow: 'hidden', backgroundColor: '--paper' },
  preview: { paddingHorizontal: 16, backgroundColor: '--panel' },
  actions: { padding: 12, borderTopWidth: 1, borderColor: '--line' },
})
