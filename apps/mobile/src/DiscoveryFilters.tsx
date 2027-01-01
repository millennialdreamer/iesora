import { useState, useDeferredValue, useMemo } from 'react'
import { StyleSheet } from 'react-native'
import { View, Text, Pressable, TextInput } from './native'
import { Button, Chip, Field, Ionicons, Sheet, ui, useApp } from './base'
import { DateEntry } from './Common'
import { saveDevice, useDevice } from './device'
import {
  pick,
  searchPins,
  typedSearch,
  finderPreferences,
  addStop,
  updateStop,
  exactHomes,
  chooseValue,
  chooseNumber,
  chooseCriterion,
  fieldError,
  spotlightSchema,
  changeLabel,
  filterSections,
  travelTabs,
  travelTab,
  inTravelTab,
  quickHighlights,
  type TravelPanel,
  sectionSummary,
  preferenceCount,
  selectedValues,
  visibleOptions,
  tripsOf,
  primaryDestination,
  withoutDestination,
  filterSummary,
  type Property,
  type Catalog,
  type DestinationPin,
  type Preferences,
  type OptionBlock,
  type SectionKey,
} from '@iesora/shared'

type Edit = { f: Preferences; set: (f: Preferences) => void; single: boolean }
const icons = {
  cost: 'wallet-outline',
  travel: 'train-outline',
  rooms: 'home-outline',
  sun: 'sunny-outline',
  nearby: 'leaf-outline',
  terms: 'key-outline',
} as const
const styles = StyleSheet.create({
  section: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '--line' },
  open: { paddingVertical: 13, minHeight: 61 },
  title: { fontWeight: '700', fontSize: 16, color: '--ink' },
  info: { padding: 13, borderRadius: 15, backgroundColor: '--tint', gap: 9 },
  caption: { color: '--muted', fontSize: 12, lineHeight: 18 },
  cell: { flex: 1, minWidth: 119 },
  option: { gap: 9 },
  tint: { color: '--link' },
  count: { fontSize: 13, fontWeight: '700', color: '--link', fontVariant: ['tabular-nums'] },
})
function Choices({ f, set, single, g }: Edit & { g: OptionBlock }) {
  const { lang } = useApp(),
    l = pick(lang)
  const [q, search] = useState('')
  const [n, more] = useState(8)
  const chosen = selectedValues(f, g.key)
  const all = visibleOptions(g, q, chosen, true)
  const options = g.search ? all.filter((v, i) => i < n || chosen.includes(v.value)) : all
  const label = l('搜索', '検索', 'Search ') + g.label
  return (
    <View style={styles.option}>
      <View style={ui.between}>
        <Text style={ui.label}>{g.label}</Text>
        {!single && g.items.length > 1 && <Text style={styles.caption}>{g.hint}</Text>}
      </View>
      {g.search && (
        <TextInput
          style={ui.field}
          placeholder={label}
          accessibilityLabel={label}
          value={q}
          maxLength={80}
          onChangeText={(v) => {
            search(v)
            more(12)
          }}
          returnKeyType="search"
        />
      )}
      <View style={ui.row}>
        {options.map((o) => (
          <Chip
            key={o.value}
            selected={chosen.includes(o.value)}
            label={o.label}
            action={() => {
              set(chooseValue(f, g.key, o.value, single))
              search('')
            }}
          />
        ))}
        {!options.length && <Text style={ui.muted}>{l('没有匹配的名称', '該当なし', 'No matches')}</Text>}
        {g.search && all.length > n && (
          <Button
            mode="link"
            label={l('更多', 'もっと見る', 'More') + ' (' + all.length + ')'}
            action={() => more(n + 24)}
          />
        )}
      </View>
    </View>
  )
}
function Destinations({
  catalog,
  f,
  set,
  single,
  search,
  apply,
  q,
  write,
}: {
  catalog: Catalog
  search: boolean
  q: string
  write: (v: string) => void
  apply: (f: Preferences) => void
} & Edit) {
  const { lang, t } = useApp(),
    l = pick(lang)
  const state = useDevice(),
    { pins = [] } = state
  const [adding, edit] = useState(false)
  const matches = useMemo(() => searchPins(catalog, q, lang), [catalog, q, lang])
  const trips = tripsOf(f)
  const usable = (p: DestinationPin) =>
    !trips.some((r) => r.target.id === p.id || (r.target.lat === p.lat && r.target.lng === p.lng))
  const available = matches.filter(usable)
  function select(p: DestinationPin) {
    const target = { id: p.id, name: p.name, lat: p.lat, lng: p.lng }
    set(search ? primaryDestination(f, target) : addStop(f, target, single))
    write('')
    edit(false)
  }
  const remaining = trips.length < (single ? 1 : 3)
  return (
    <View style={ui.stack}>
      {search && !q && (
        <Text style={ui.muted}>
          {l(
            '也可以直接输入「到新宿30分钟直达 8万以内」',
            '例「新宿まで30分 直通 8万円以内」',
            'Try “to Shinjuku 30 min direct 80k”',
          )}
        </Text>
      )}
      {!search && (
        <View style={ui.between}>
          <Text style={ui.label}>{l('通勤目的地', '通勤先', 'Destinations')}</Text>
          {!single && (
            <Text style={styles.caption}>
              {l('最多 3 个，需同时满足', '3件まで・すべて必須', 'Up to 3 · all required')}
            </Text>
          )}
        </View>
      )}
      {trips.map(({ target, ...rest }, i) => {
        const update = (patch: typeof rest) => set(updateStop(f, i, { target, ...rest, ...patch }, single))
        const rel = l('移除', '削除', 'Remove ') + target.name
        return (
          <View key={target.id} style={styles.info}>
            <View style={ui.between}>
              <Text style={[ui.label, ui.flex, styles.tint]}>
                {i + 1} · {target.name}
              </Text>
              <Pressable
                accessibilityLabel={rel}
                accessibilityRole="button"
                onPress={() => set(updateStop(f, i, undefined, single))}
                hitSlop={9}
              >
                <Ionicons name="close-circle" size={23} color="--muted" />
              </Pressable>
            </View>
            <Field
              label={l('最长通勤 · 分钟', '所要時間 · 分', 'Commute limit · min')}
              keyboardType="number-pad"
              accessibilityLabel={l('到', '目的地', 'To ') + target.name}
              value={rest.commute?.toString() ?? ''}
              maxLength={3}
              placeholder="30"
              onChangeText={(v) => {
                const val = v.replace(/\D/g, '')
                update({ commute: val ? Number(val) : undefined })
              }}
            />
            <Text style={ui.label}>{l('换乘次数', '乗換回数', 'Transfers')}</Text>
            <View style={ui.row}>
              {([undefined, 0, 1, 2] as const).map((n) => (
                <Chip
                  label={changeLabel(n, lang)}
                  key={n ?? 'any'}
                  selected={rest.changes === n}
                  action={() => update({ changes: n })}
                />
              ))}
            </View>
          </View>
        )
      })}
      {(search || remaining) &&
        (search || !trips.length || adding ? (
          <>
            <TextInput
              accessibilityLabel={
                search ? t('search') : l('搜索通勤目的地', '通勤先検索', 'Search destinations')
              }
              autoFocus={search}
              value={q}
              onChangeText={write}
              maxLength={120}
              style={ui.field}
              placeholder={
                search
                  ? l('搜索学校、车站、区域', '学校・駅・エリア', 'School, station or area')
                  : l('搜索学校、车站、地标', '学校・駅・ランドマーク', 'School, station or landmark')
              }
              returnKeyType="search"
              onSubmitEditing={() => {
                if (search && q.trim()) apply(typedSearch(catalog, q, lang, f))
              }}
            />
            <View style={ui.row}>
              {available.map((p) => (
                <Chip key={p.id} label={p.name} action={() => select(p)} />
              ))}
            </View>
            {search && !!q.trim() && (
              <Button
                mode="link"
                icon="search-outline"
                label={l('搜索房源', '物件検索', 'Search homes') + ' · ' + q.trim()}
                action={() => apply(typedSearch(catalog, q, lang, f))}
              />
            )}
            {pins
              .filter((p) => (search || usable(p)) && p.name.toLowerCase().includes(q.trim().toLowerCase()))
              .map((p) => (
                <View style={ui.between} key={p.id}>
                  <Button icon="pin-outline" mode="link" label={p.name} action={() => select(p)} />
                  {search && (
                    <Pressable
                      accessibilityLabel={l('移除标记', 'ピンを削除', 'Remove pin')}
                      hitSlop={9}
                      onPress={() => {
                        const { spotlight, discovery } = state
                        saveDevice({
                          pins: pins.filter((r) => r.id !== p.id),
                          ...(discovery ? { discovery: withoutDestination(discovery, p.id) } : {}),
                          ...(spotlight?.target?.id === p.id ? { spotlight: undefined } : {}),
                        })
                        set(withoutDestination(f, p.id))
                      }}
                    >
                      <Ionicons name="trash-outline" size={18} color="--muted" />
                    </Pressable>
                  )}
                </View>
              ))}
            {!available.length && !search && (
              <Text style={ui.muted}>
                {l(
                  '没找到？可先在地图标记这个地点。',
                  '地図にピンを追加できます。',
                  'Try pinning it on the map.',
                )}
              </Text>
            )}
          </>
        ) : (
          <Button
            icon="add"
            label={l('添加目的地', '目的地を追加', 'Add destination')}
            action={() => edit(true)}
            mode="soft"
          />
        ))}
      <Text style={styles.caption}>
        {l(
          '含两端步行和候车，时间为估算。',
          '徒歩と待ち時間を含む目安です。',
          'Estimates include walking and waiting.',
        )}
      </Text>
    </View>
  )
}

type Props = {
  catalog: Catalog
  initial: Preferences
  search?: boolean
  close: () => void
  done: (f: Preferences) => void
  scope?: Property[]
}
export function DiscoveryFilters({ catalog, initial, close, search = false, done, scope }: Props) {
  const { lang } = useApp(),
    l = pick(lang)
  const single = scope !== undefined
  const [f, set] = useState(initial)
  const [q, write] = useState(search ? (initial.text ?? '') : '')
  const sections = useMemo(() => filterSections(catalog, lang), [catalog, lang])
  const [open, expand] = useState<SectionKey | undefined>(() =>
    single ? sections.find((s) => sectionSummary(s, initial, lang).length)?.id : 'cost',
  )
  const [tab, pickTab] = useState<TravelPanel>(() => travelTab(initial))
  const draft = useDeferredValue(f)
  const count = useMemo(
    () => (search ? 0 : exactHomes(scope ?? catalog.homes, draft).length),
    [search, scope, catalog, draft],
  )
  const summary = filterSummary(sections, f, lang)
  const parsed = (single ? spotlightSchema : finderPreferences).safeParse(f)
  const invalid =
    fieldError(f, lang) ||
    (!parsed.success && (!single || preferenceCount(f))
      ? l(
          '请核对数值、日期和通勤时间',
          '数値・日付・所要時間をご確認ください',
          'Check values, dates and commute limits',
        )
      : '')
  const canApply = !invalid && parsed.success
  function apply(next: Preferences) {
    if (!(single ? spotlightSchema : finderPreferences).safeParse(next).success || fieldError(next, lang))
      return
    close()
    done(next)
  }
  const title = search
    ? l('想住在哪儿？', 'どこに住む？', 'Where to live?')
    : single
      ? l('自定义高亮', 'カスタム表示', 'Custom highlight')
      : l('找房偏好', '検索条件', 'Home preferences')
  const submit = single
    ? l('只看符合的房源', '該当物件だけ表示', 'Show matches')
    : l('应用条件', '適用する', 'Apply filters')
  const dest = <Destinations {...{ catalog, f, set, single, search, apply, q, write }} />
  return (
    <Sheet
      title={title}
      close={close}
      foot={
        <>
          <Button
            label={l('重置', 'リセット', 'Reset')}
            mode="link"
            action={() => {
              set({})
              write('')
            }}
          />
          <View style={ui.flex}>
            {!!invalid && (
              <Text accessibilityRole="alert" style={ui.muted}>
                {invalid}
              </Text>
            )}
            <Button
              wide
              label={
                submit + (search || !canApply ? '' : ' · ' + (draft !== f ? '…' : count.toLocaleString()))
              }
              disabled={!canApply}
              action={() =>
                apply(
                  search ? (q.trim() ? typedSearch(catalog, q, lang, f) : { ...f, text: undefined }) : f,
                )
              }
            />
          </View>
        </>
      }
    >
      {search ? (
        dest
      ) : (
        <View>
          {single && (
            <View style={styles.info}>
              <Text style={[ui.label, styles.tint]}>
                {summary[0] || l('选择一个条件', '条件を1つ選択', 'Pick one criterion')}
              </Text>
              <Text style={ui.muted}>
                {l(
                  '地图和列表只显示符合的房源。切回费用即可恢复。',
                  '地図と一覧を絞り込みます。料金表示で元に戻ります。',
                  'Map and list show matches only. Return to prices to restore all results.',
                )}
              </Text>
            </View>
          )}
          {!!f.text && (
            <Button label={f.text} icon="close" mode="soft" action={() => set({ ...f, text: undefined })} />
          )}
          {single && !open && (
            <View style={[ui.row, { marginTop: 13 }]}>
              {quickHighlights(sections, lang).map(({ rule, label }) => (
                <Chip
                  key={label}
                  label={label}
                  selected={summary[0] === label}
                  action={() => set(summary[0] === label ? {} : rule)}
                />
              ))}
            </View>
          )}
          {sections.map((section) => {
            const { id, title, subtitle, groups, fields } = section
            const selected = sectionSummary(section, f, lang)
            const active = id === open
            return (
              <View key={id} style={styles.section}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={title}
                  accessibilityState={{ expanded: active }}
                  style={[ui.between, styles.open]}
                  onPress={() => expand(active ? undefined : id)}
                >
                  <Ionicons name={icons[id]} size={21} color="--link" />
                  <View style={[ui.flex, { gap: 4 }]}>
                    <Text style={[styles.title, active && styles.tint]}>{title}</Text>
                    {!active && (
                      <Text style={[styles.caption, selected.length > 0 && styles.tint]} numberOfLines={1}>
                        {selected.length ? selected.join(' · ') : subtitle}
                      </Text>
                    )}
                  </View>
                  {!!selected.length && <Text style={styles.count}>{selected.length}</Text>}
                  <Ionicons name={active ? 'chevron-up' : 'chevron-down'} color="--muted" size={17} />
                </Pressable>
                {active && (
                  <View style={[ui.stack, { paddingBottom: 19 }]}>
                    {id === 'travel' && (
                      <>
                        <View
                          style={[
                            ui.between,
                            { gap: 3, backgroundColor: '--paper', padding: 4, borderRadius: 14 },
                          ]}
                        >
                          {travelTabs(f, lang).map(({ key, name, count }) => (
                            <Pressable
                              key={key}
                              accessibilityRole="tab"
                              accessibilityState={{ selected: tab === key }}
                              onPress={() => pickTab(key)}
                              style={[
                                ui.flex,
                                {
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  minHeight: 39,
                                  borderRadius: 10,
                                },
                                tab === key && { backgroundColor: '--tint' },
                              ]}
                            >
                              <Text style={[ui.label, tab === key && styles.tint]}>
                                {name}
                                {count ? ' · ' + count : ''}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                        {tab === 'dest' && dest}
                      </>
                    )}
                    {!!fields.length && (
                      <View style={[ui.row, { alignItems: 'flex-end' }]}>
                        {fields.map(({ key, label, unit, placeholder, max }) => (
                          <View style={styles.cell} key={key}>
                            <Field
                              label={label + ' · ' + unit}
                              keyboardType="number-pad"
                              maxLength={String(max).length}
                              placeholder={placeholder}
                              accessibilityLabel={label}
                              value={f[key]?.toString() ?? ''}
                              onChangeText={(v) => set(chooseNumber(f, key, v.replace(/\D/g, ''), single))}
                            />
                          </View>
                        ))}
                      </View>
                    )}
                    {id === 'cost' && (
                      <>
                        <DateEntry
                          optional
                          label={l('希望入住日期', '入居希望日', 'Move-in date')}
                          value={f.date ?? ''}
                          onChange={(v) => set(chooseCriterion(f, { date: v || undefined }, single))}
                        />
                        <Text style={styles.caption}>
                          {l(
                            '月支出含管理费。入住费待核实的房源单列。',
                            '管理費込み。初期費用不明は別に表示。',
                            'Monthly includes management. Unconfirmed costs are separate.',
                          )}
                        </Text>
                      </>
                    )}
                    {groups
                      .filter((g) => id !== 'travel' || inTravelTab(g, tab))
                      .map((g, i) => (
                        <Choices key={g.key + i} {...{ g, f, set, single }} />
                      ))}
                    {(id === 'nearby' || id === 'sun') && (
                      <Text style={styles.caption}>
                        {l(
                          '只匹配有记录的房源，景观和距离以实地为准。',
                          '記載のある物件のみ。眺望と距離は現地でご確認ください。',
                          'Only documented matches. Verify views and distances in person.',
                        )}
                      </Text>
                    )}
                  </View>
                )}
              </View>
            )
          })}
        </View>
      )}
    </Sheet>
  )
}

export function PlaceSheet({
  pin,
  close,
  done,
}: {
  pin: { lat: number; lng: number }
  close: () => void
  done: (pin: DestinationPin) => void
}) {
  const { lang } = useApp(),
    l = pick(lang)
  const [name, set] = useState('')
  const full = (useDevice().pins?.length ?? 0) >= 20
  return (
    <Sheet
      title={l('标记地点', 'ピンを保存', 'Save a place')}
      close={close}
      foot={
        <Button
          wide
          disabled={full || !name.trim()}
          label={l('保存并查看通勤', '保存して通学時間を見る', 'Save and see travel times')}
          action={() => {
            done({ ...pin, name: name.trim(), id: 'pin-' + Date.now() })
            close()
          }}
        />
      }
    >
      {full && (
        <Text style={ui.note}>
          {l(
            '已存 20 个地点，请先在搜索中删除一个。',
            '検索でピンを削除してください。',
            'Remove one of your 20 pins first.',
          )}
        </Text>
      )}
      <Field
        autoFocus
        label={l('给地点起个名字', 'ピンの名前', 'Name')}
        placeholder={l('例如 打工地点', 'アルバイト先', 'Part-time job')}
        value={name}
        onChangeText={set}
        maxLength={40}
      />
      <Text style={ui.muted}>
        {l(
          '地点保存在这台设备上，不会随房源分享。',
          '端末に保存し、物件リンクに含めません。',
          'Saved on this device and excluded from shared links.',
        )}
      </Text>
      <Text style={ui.muted}>
        {pin.lat.toFixed(5)} · {pin.lng.toFixed(5)}
      </Text>
    </Sheet>
  )
}
