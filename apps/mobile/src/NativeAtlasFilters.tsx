import { AreaGuide } from './Areas'
import { useMemo, useState, type ReactNode } from 'react'
import { Pressable, Text, View } from './native'
import {
  clearedSearch,
  emptyProfile,
  filterChips,
  findPlaces,
  findStops,
  foldText,
  jstDate,
  layouts,
  localized,
  neededTags,
  nextSearch,
  parseWish,
  pick,
  placePatch,
  profileWords,
  saveText,
  tags,
  understand,
  type Patch,
  type Profile,
  type School,
  type Station,
  type Tag,
} from '@iesora/shared'
import { Button, Chip, Field, Ionicons, Sheet, ui, useApp } from './base'
import { saveDevice, useDevice } from './device'
import { atlasLabels, danger, green } from './NativeAtlasTexts'

export type AtlasPanel = 'search' | 'filter' | 'sort' | 'rentMax' | 'initialMax' | 'trip' | 'moveIn' | 'who'
export type Count = (patch: Patch) => { all: number; fit: number }
type Catalog = { schools: School[]; stations: Station[] }
type Props = Catalog & {
  params: URLSearchParams
  panel: AtlasPanel
  close: () => void
  change: (patch: Patch) => void
  reset: () => void
  count: Count
  sorts: Record<string, string>
  showLanguage: () => void
}
/** Another school keeps the budgets and drops the old place, map area and drawing. */
export const schoolSearch = (query: string | undefined, schoolId: string) =>
  nextSearch(new URLSearchParams(query ?? ''), {
    schoolId,
    q: '',
    stationId: '',
    area: '',
    to: '',
    box: '',
    poly: '',
  }).toString()

const showing = (n: number, lang: 'zh' | 'ja' | 'en') =>
  pick(lang)('看 ' + n + ' 套', n + '件を見る', 'Show ' + n + (n === 1 ? ' home' : ' homes'))
export const some = (n: number, lang: 'zh' | 'ja' | 'en') => pick(lang)(n + ' 套', n + '件', String(n))

export function Choice<T extends string | number>({
  label,
  value,
  options,
  set,
}: {
  label: string
  value: T | undefined
  options: { v: T; name: string; n?: number }[]
  set: (v: T) => void
}) {
  const { lang } = useApp()
  return (
    <View style={ui.tight}>
      <Text style={ui.label}>{label}</Text>
      <View style={ui.row}>
        {options.map(({ v, name, n }) => (
          <Chip
            key={String(v)}
            label={name}
            note={n === undefined ? undefined : some(n, lang)}
            selected={v === value}
            action={() => set(v)}
          />
        ))}
      </View>
    </View>
  )
}
function PlaceRow({ place, choose, on }: { place: School | Station; choose: () => void; on?: boolean }) {
  const { lang, t } = useApp()
  const school = 'propertyCount' in place
  return (
    <Pressable
      accessibilityRole="button"
      onPress={choose}
      style={[ui.between, ui.line, { paddingBottom: 7 }]}
    >
      <Ionicons name={school ? 'school-outline' : 'train-outline'} size={20} color={green} />
      <View style={ui.flex}>
        <Text style={ui.label}>{localized(place, lang)}</Text>
        <Text style={ui.muted} numberOfLines={1}>
          {school ? place.city + ' · ' + place.propertyCount + ' ' + t('found') : place.lines.join(' · ')}
        </Text>
      </View>
      {on && <Ionicons name="checkmark-circle" size={19} color={green} />}
    </Pressable>
  )
}
function PlaceSearch({ params, schools, stations, change, count, close }: Props) {
  const { t, lang } = useApp()
  const l = pick(lang)
  const { recent } = useDevice()
  const [guiding, guide] = useState(false)
  const [value, type] = useState(params.get('q') ?? '')
  const text = value.trim()
  const wish = useMemo(
    () => (text.length < 2 ? undefined : parseWish(text, { schools, stations })),
    [text, schools, stations],
  )
  const chips = wish
    ? filterChips(new URLSearchParams(wish.patch), { schools, stations }, lang).filter((x) => x.label)
    : []
  // A bare place name is a place, not a sentence.
  const sentence =
    chips.length > 1 || (chips.length === 1 && !/^(schoolId|stationId|to)/.test(chips[0]!.key))
  const found = {
    schools: text ? findPlaces(schools, text) : schools,
    stations: text ? findPlaces(stations, text) : stations,
  }
  const stops = text
    ? findStops(text).filter((s) => !stations.some((x) => foldText(x.nameJa) === foldText(s.ja)))
    : []
  const apply = (patch: Patch, said: string) => {
    change(patch)
    if (said) saveDevice((d) => ({ recent: [said, ...d.recent.filter((x) => x !== said)].slice(0, 6) }))
    close()
  }
  const walk = params.get('campusMax') ?? ''
  const submit = (said = text) => apply(understand(said, { schools, stations }, lang, walk), said)
  const examples = [
    l(
      '早稻田附近，月付8万内，不要保证人',
      '早稲田、家賃8万円以下、保証人不要',
      'near Waseda under 80000 yen no guarantor',
    ),
    l('到新宿40分钟，1K，3月入住', '新宿駅まで40分、1K、3月入居', 'to Shinjuku 40 min, 1K'),
  ]
  return (
    <Sheet
      title={t('search')}
      close={close}
      foot={
        <Button
          mode="accent"
          wide
          icon="search-outline"
          label={
            sentence
              ? showing(count({ ...clearedSearch(), ...wish!.patch }).fit, lang)
              : text
                ? atlasLabels(lang).keyword + ' · ' + text
                : t('allHomes')
          }
          action={() => submit()}
        />
      }
    >
      <Field
        label={t('searchHint')}
        placeholder={l('学校、车站，或一句话', '学校・駅・希望条件', 'Campus, station or a sentence')}
        autoFocus
        returnKeyType="search"
        maxLength={120}
        value={value}
        onChangeText={type}
        onSubmitEditing={() => submit()}
      />
      {wish && sentence && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={l('按这些条件找', 'この条件で探す', 'Search with these')}
          onPress={() => apply({ ...clearedSearch(), ...wish.patch }, text)}
          style={[ui.box, { gap: 9 }]}
        >
          <View style={ui.between}>
            <Text style={ui.label}>{l('按这些条件找', 'この条件で探す', 'Search with these')}</Text>
            <Text style={[ui.label, { color: green }]}>
              {some(count({ ...clearedSearch(), ...wish.patch }).fit, lang)}
            </Text>
          </View>
          <View style={ui.row}>
            {chips.map((x) => (
              <Text key={x.key} style={ui.tag}>
                {x.label}
              </Text>
            ))}
          </View>
          {!!wish.rest && (
            <Text style={ui.muted}>
              {l('没用上：', '未使用：', 'Not used: ')}
              {wish.rest}
            </Text>
          )}
        </Pressable>
      )}
      {!text && (
        <View style={ui.tight}>
          <Button
            mode="soft"
            icon="compass-outline"
            label={l('不知道住哪？帮我选一带', 'エリアが決まらない方へ', 'Not sure where? Let us suggest')}
            action={() => guide(true)}
          />
          {guiding && (
            <AreaGuide
              schoolId={params.get('schoolId') ?? undefined}
              count={(patch) => count({ ...clearedSearch(), ...patch })}
              apply={(patch) => {
                change({ ...clearedSearch(), ...patch })
                close()
              }}
              close={() => guide(false)}
            />
          )}
          {recent.length > 0 && <Text style={ui.h3}>{l('最近找过', '最近の検索', 'Recent')}</Text>}
          {recent.map((x) => (
            <Button key={x} mode="link" icon="time-outline" label={x} action={() => submit(x)} />
          ))}
          <Text style={ui.h3}>{l('可以这样说', '入力例', 'Try saying')}</Text>
          {examples.map((x) => (
            <Button key={x} mode="link" icon="sparkles-outline" label={x} action={() => type(x)} />
          ))}
        </View>
      )}
      {(['schools', 'stations'] as const).map(
        (k) =>
          found[k].length > 0 && (
            <View key={k} style={ui.tight}>
              <Text style={ui.h3}>{t(k === 'schools' ? 'school' : 'station')}</Text>
              {found[k].slice(0, text ? 12 : 8).map((s) => (
                <PlaceRow
                  key={s.id}
                  place={s}
                  on={params.get('schoolId') === s.id || !!params.get('stationId')?.includes(s.id)}
                  choose={() => apply(placePatch(s, walk), localized(s, lang))}
                />
              ))}
            </View>
          ),
      )}
      {stops.length > 0 && (
        <View style={ui.tight}>
          <Text style={ui.h3}>{l('坐车能到的车站', '電車で通える駅', 'Commute to a station')}</Text>
          {stops.map((s) => (
            <Button
              key={s.ja}
              mode="link"
              icon="train-outline"
              label={s.ja + ' · ' + l('30 分钟内的房', '30分以内の物件', 'homes within 30 min')}
              action={() => apply({ ...clearedSearch(), to: s.ja, tripMax: '30' }, s.ja)}
            />
          ))}
        </View>
      )}
    </Sheet>
  )
}
const digits = (text: string, decimal = false) => {
  const next = text.normalize('NFKC').replace(/[,\s]/g, '')
  return (decimal ? /^\d*\.?\d*$/ : /^\d*$/).test(next) ? next.slice(0, 9) : undefined
}
/** Any single choice: chips, an exact value, a live count and one button at the bottom. */
function Pane({
  title,
  close,
  apply,
  any,
  n,
  bad,
  children,
}: {
  title: string
  close: () => void
  apply: () => void
  any?: () => void
  n: number
  bad?: boolean
  children: ReactNode
}) {
  const { t, lang } = useApp()
  return (
    <Sheet
      title={title}
      close={close}
      foot={
        <>
          {any && <Button mode="soft" label={t('any')} action={any} />}
          <Button
            mode="accent"
            wide
            icon="search-outline"
            label={showing(n, lang)}
            disabled={bad}
            action={apply}
          />
        </>
      }
    >
      {children}
    </Sheet>
  )
}
const money = {
  rentMax: [60000, 70000, 80000, 90000, 100000, 120000],
  initialMax: [200000, 250000, 270000, 300000, 350000, 400000],
}
function MoneyPane({ params, count, change, close, field }: Props & { field: 'rentMax' | 'initialMax' }) {
  const { t, lang } = useApp()
  const a = atlasLabels(lang)
  const [value, set] = useState(params.get(field) ?? '')
  const done = (v: string) => {
    change({ [field]: v })
    close()
  }
  const n = count({ [field]: value }).fit
  return (
    <Pane
      title={field === 'rentMax' ? a.monthly : a.initialSum}
      close={close}
      apply={() => done(value)}
      any={() => done('')}
      n={n}
    >
      <View style={ui.row}>
        {money[field].map((v) => (
          <Chip
            key={v}
            label={a.money(v)}
            note={some(count({ [field]: v }).fit, lang)}
            selected={value === String(v)}
            action={() => set(String(v))}
          />
        ))}
      </View>
      <Field
        label={field === 'rentMax' ? a.monthlyMax : a.initialMax}
        value={value}
        placeholder={t('any')}
        keyboardType="number-pad"
        onChangeText={(x) => set((old) => digits(x) ?? old)}
        onSubmitEditing={() => done(value)}
      />
      <Text style={ui.muted}>{t('feeTip')}</Text>
    </Pane>
  )
}
function TripPane({ params, count, change, close }: Props) {
  const { t, lang } = useApp()
  const l = pick(lang)
  const [walk, setWalk] = useState(!!params.get('campusMax') && !params.get('tripMax'))
  const [minutes, setMinutes] = useState(params.get(walk ? 'campusMax' : 'tripMax') ?? '')
  const [changes, setChanges] = useState(params.get('transferMax') ?? '')
  const patch = (m = minutes, x = changes): Patch =>
    walk ? { campusMax: m, tripMax: '', transferMax: '' } : { campusMax: '', tripMax: m, transferMax: x }
  const done = (p: Patch) => {
    change(p)
    close()
  }
  return (
    <Pane
      title={l('通学时间', '通学時間', 'Commute')}
      close={close}
      apply={() => done(patch())}
      any={() => done(patch('', ''))}
      n={count(patch()).fit}
    >
      {!!params.get('schoolId') && (
        <Choice
          label={l('怎么去学校', '通学手段', 'How you get there')}
          value={walk ? 'walk' : 'rail'}
          options={[
            { v: 'rail', name: l('坐车或走路，取快的', '電車・徒歩の速い方', 'Train or walk') },
            { v: 'walk', name: l('只走路', '徒歩のみ', 'Walk only') },
          ]}
          set={(v) => {
            setWalk(v === 'walk')
            setMinutes('')
          }}
        />
      )}
      <Choice
        label={l('从家门到校门', '玄関から校門まで', 'Door to door')}
        value={minutes}
        options={(walk ? [5, 10, 15, 20, 30] : [15, 20, 30, 40, 50, 60]).map((v) => ({
          v: String(v),
          name: l(v + ' 分钟内', v + '分以内', '≤ ' + v + ' min'),
          n: count(patch(String(v))).fit,
        }))}
        set={setMinutes}
      />
      {!walk && (
        <Choice
          label={l('换乘', '乗換', 'Transfers')}
          value={changes}
          options={[
            { v: '0', name: l('不换乘', 'なし', 'Direct'), n: count(patch(minutes, '0')).fit },
            { v: '1', name: l('最多 1 次', '1回まで', 'Up to 1'), n: count(patch(minutes, '1')).fit },
            { v: '', name: t('any') },
          ]}
          set={setChanges}
        />
      )}
      <Text style={ui.muted}>
        {l(
          '按站间距离估算，含走路、等车和换乘的时间，早高峰会更久。',
          '駅間距離からの目安です（徒歩・待ち時間・乗換を含む）。ラッシュ時は長くなります。',
          'Estimated from station distances, including walking, waiting and changes. Rush hour takes longer.',
        )}
      </Text>
    </Pane>
  )
}
const isDay = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s))
function MoveInPane({ params, count, change, close }: Props) {
  const { lang } = useApp()
  const l = pick(lang)
  const today = jstDate(),
    year = Number(today.slice(0, 4))
  const [date, set] = useState(params.get('moveIn') ?? '')
  const coming = ['03-25', '04-01', '09-20', '10-01']
    .map((d) => (year + '-' + d >= today ? year : year + 1) + '-' + d)
    .sort()
  const show = (d: string) => {
    const [, m, day] = d.split('-').map(Number)
    return lang === 'en' ? m + '/' + day : m + '月' + day + '日'
  }
  const done = (moveIn: string) => {
    change({ moveIn })
    close()
  }
  const bad = !!date && !isDay(date)
  return (
    <Pane
      title={atlasLabels(lang).moveIn}
      close={close}
      apply={() => done(date)}
      any={() => done('')}
      n={count({ moveIn: bad ? '' : date }).fit}
      bad={bad}
    >
      <Choice
        label={l('最晚哪天能搬进去', 'いつまでに入居したいか', 'Ready to move in by')}
        value={date}
        options={[
          { v: today, name: l('现在就能', '今すぐ', 'Now'), n: count({ moveIn: today }).fit },
          ...coming.map((d) => ({ v: d, name: show(d), n: count({ moveIn: d }).fit })),
        ]}
        set={set}
      />
      <Field
        label={l('选别的日期', '日付を入力', 'Another date')}
        placeholder="YYYY-MM-DD"
        value={date}
        maxLength={10}
        onChangeText={set}
      />
    </Pane>
  )
}
function WhoPane({ params, count, change, close }: Props) {
  const { lang, t } = useApp()
  const { profile } = useDevice()
  const w = profileWords(lang)
  const [p, set] = useState<Profile>(profile ?? emptyProfile)
  const need = neededTags(p).join(',')
  return (
    <Sheet
      title={w.title}
      close={close}
      foot={
        <>
          {!!params.get('need') && (
            <Button
              mode="soft"
              label={t('any')}
              action={() => {
                change({ need: '' })
                close()
              }}
            />
          )}
          <Button
            mode="accent"
            wide
            label={showing(count({ need }).fit, lang)}
            action={() => {
              saveDevice({ profile: p })
              change({ need })
              close()
            }}
          />
        </>
      }
    >
      <Text style={ui.muted}>{w.lead}</Text>
      <Choice
        label={w.visa}
        value={p.visa}
        options={(['student', 'work', 'other'] as const).map((v) => ({ v, name: w.visas[v] }))}
        set={(visa) => set({ ...p, visa })}
      />
      <Choice
        label={w.where}
        value={p.overseas ? 'a' : 'j'}
        options={[
          { v: 'a', name: w.abroad },
          { v: 'j', name: w.japan },
        ]}
        set={(v) => set({ ...p, overseas: v === 'a' })}
      />
      <Choice
        label={w.guarantor}
        value={p.guarantor ? 'y' : 'n'}
        options={[
          { v: 'n', name: w.no },
          { v: 'y', name: w.yes },
        ]}
        set={(v) => set({ ...p, guarantor: v === 'y' })}
      />
      <Choice
        label={w.japanese}
        value={p.japanese}
        options={w.levels.map((name, v) => ({ v: v as Profile['japanese'], name }))}
        set={(japanese) => set({ ...p, japanese })}
      />
      {p.japanese < 2 && <Text style={ui.note}>{w.language}</Text>}
    </Sheet>
  )
}
/** Long lists of places are searched, not scrolled. */
function PlacePick<T extends School | Station>({
  label,
  all,
  chosen,
  toggle,
}: {
  label: string
  all: T[]
  chosen: string[]
  toggle: (id: string) => void
}) {
  const { lang } = useApp()
  const [q, type] = useState('')
  const list = q.trim() ? findPlaces(all, q).slice(0, 8) : all.slice(0, 6)
  const extra = all.filter((x) => chosen.includes(x.id) && !list.includes(x))
  return (
    <View style={ui.tight}>
      <Field
        label={label}
        value={q}
        onChangeText={type}
        placeholder={pick(lang)('输入名字找', '名前で検索', 'Type a name')}
      />
      <View style={ui.row}>
        {[...extra, ...list].map((s) => (
          <Chip
            key={s.id}
            label={localized(s, lang)}
            selected={chosen.includes(s.id)}
            action={() => toggle(s.id)}
          />
        ))}
      </View>
    </View>
  )
}
const numbers = [
  'rentMin',
  'rentMax',
  'initialMax',
  'tripMax',
  'campusMax',
  'walkMax',
  'sizeMin',
  'sizeMax',
] as const
type Numeric = (typeof numbers)[number]
const listOf = (s: string | undefined) => (s ?? '').split(',').filter(Boolean)
const flip = (all: string[], x: string) => (all.includes(x) ? all.filter((y) => y !== x) : [...all, x])
function More(props: Props) {
  const { params, schools, stations, change, count, close, reset, sorts, showLanguage } = props
  const { t, lang } = useApp()
  const a = atlasLabels(lang),
    l = pick(lang)
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries([...params.entries()]),
  )
  const [mode, setMode] = useState<'tags' | 'prefer'>('tags')
  const [find, search] = useState('')
  const q = foldText(find)
  const visible = (...names: string[]) => !q || names.some((n) => foldText(n).includes(q))
  const set = (k: string, v: string) => setDraft((d) => ({ ...d, [k]: v }))
  const { pick: _pick, view: _view, ...values } = draft
  const patch: Patch = {
    ...Object.fromEntries([...params.keys()].map((k) => [k, ''])),
    ...values,
    ...(draft.schoolId
      ? {}
      : { campusMax: '', school2: '', ...(draft.to ? {} : { tripMax: '', transferMax: '' }) }),
  }
  const n = (k: Numeric) => (draft[k] ? Number(draft[k]) : undefined)
  const invalid =
    (n('rentMin') ?? 0) > (n('rentMax') ?? Infinity) ||
    (n('sizeMin') ?? 0) > (n('sizeMax') ?? Infinity) ||
    (n('walkMax') ?? 1) > 60 ||
    (n('walkMax') ?? 1) < 1 ||
    (n('tripMax') ?? 1) > 240 ||
    (n('campusMax') ?? 1) > 240 ||
    (!!draft.moveIn && !isDay(draft.moveIn))
  const labels: Record<Numeric, string> = {
    rentMin: a.monthlyMin,
    rentMax: a.monthlyMax,
    initialMax: a.initialMax,
    tripMax: l('通学时间上限（分钟）', '通学時間の上限（分）', 'Max. commute (min)'),
    campusMax: a.campusMax,
    walkMax: t('walkMax'),
    sizeMin: t('area') + ' · ' + t('min') + ' (m²)',
    sizeMax: t('area') + ' · ' + t('max') + ' (m²)',
  }
  const words: Partial<Record<Numeric, string>> = {
    rentMin: l('房租 租金', '家賃', 'rent'),
    rentMax: l('房租 租金', '家賃', 'rent'),
    tripMax: l('电车 通勤', '電車 通勤', 'train'),
    sizeMin: l('平米 大小', '広さ', 'size'),
    sizeMax: l('平米 大小', '広さ', 'size'),
  }
  const lines = [...new Set(stations.flatMap((s) => s.lines))].sort()
  const chosen = listOf(draft.stationId)
  const shownTags = tags.filter((x) => visible(t(x), x))
  const marked = (x: Tag) =>
    listOf(draft.tags).includes(x) ? 'tags' : listOf(draft.prefer).includes(x) ? 'prefer' : ''
  const text = (k: 'q' | 'area', label: string) =>
    visible(label) && (
      <Field label={label} value={draft[k] ?? ''} maxLength={100} onChangeText={(v) => set(k, v)} />
    )
  const total = invalid ? 0 : count(patch).fit
  return (
    <Sheet
      title={t('filter')}
      close={close}
      foot={
        <>
          <Button
            mode="soft"
            label={t('reset')}
            action={() => {
              reset()
              close()
            }}
          />
          <Button
            mode="accent"
            wide
            icon="search-outline"
            label={showing(total, lang)}
            disabled={invalid}
            action={() => {
              change(patch)
              close()
            }}
          />
        </>
      }
    >
      <Field
        label={l('在筛选里找', '条件を検索', 'Find a filter')}
        value={find}
        onChangeText={search}
        placeholder={l('比如：宠物、面积、换锁', '例：ペット、広さ', 'pets, size…')}
      />
      {invalid && <Text style={{ color: danger }}>{a.limitsError}</Text>}
      {visible(t('sort')) && (
        <Choice
          label={t('sort')}
          value={draft.sort || 'recommended'}
          options={Object.entries(sorts).map(([v, name]) => ({ v, name }))}
          set={(v) => set('sort', v)}
        />
      )}
      {visible(t('school')) && (
        <PlacePick
          label={t('school')}
          all={schools}
          chosen={draft.schoolId ? [draft.schoolId] : []}
          toggle={(id) => set('schoolId', draft.schoolId === id ? '' : id)}
        />
      )}
      {!!draft.schoolId && visible(t('school')) && (
        <PlacePick
          label={l('第二所学校（合租或两个校区）', '2校目（ルームシェア・別キャンパス）', 'Second campus')}
          all={schools.filter((s) => s.id !== draft.schoolId)}
          chosen={draft.school2 ? [draft.school2] : []}
          toggle={(id) => set('school2', draft.school2 === id ? '' : id)}
        />
      )}
      {numbers.map((k) => {
        if (!visible(labels[k], words[k] ?? '')) return null
        if (k === 'campusMax' && !draft.schoolId) return null
        if (k === 'tripMax' && !draft.schoolId && !draft.to)
          return (
            <Text key={k} style={ui.muted}>
              {a.chooseSchool}
            </Text>
          )
        const decimal = k.startsWith('size')
        return (
          <Field
            key={k}
            label={labels[k]}
            value={draft[k] ?? ''}
            keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
            placeholder={t('any')}
            onChangeText={(v) => {
              const next = digits(v, decimal)
              if (next !== undefined) set(k, next)
            }}
          />
        )
      })}
      {visible(a.moveIn, l('日期', '日付', 'date')) && (
        <Field
          label={a.moveIn}
          placeholder="YYYY-MM-DD"
          maxLength={10}
          value={draft.moveIn ?? ''}
          onChangeText={(v) => set('moveIn', v)}
        />
      )}
      {visible(t('station'), l('线路', '路線', 'line')) && (
        <>
          <PlacePick
            label={t('station')}
            all={stations}
            chosen={chosen}
            toggle={(id) => set('stationId', flip(chosen, id).join(','))}
          />
          <Text style={ui.label}>{l('或者一整条线', '路線ごと', 'Or a whole line')}</Text>
          <View style={ui.row}>
            {lines.map((x) => {
              const ids = stations.filter((s) => s.lines.includes(x)).map((s) => s.id)
              const on = ids.every((id) => chosen.includes(id))
              return (
                <Chip
                  key={x}
                  label={x}
                  selected={on}
                  action={() =>
                    set(
                      'stationId',
                      (on
                        ? chosen.filter((id) => !ids.includes(id))
                        : [...new Set([...chosen, ...ids])]
                      ).join(','),
                    )
                  }
                />
              )
            })}
          </View>
        </>
      )}
      {visible(t('layout'), ...layouts) && (
        <View style={ui.tight}>
          <Text style={ui.label}>{t('layout')}</Text>
          <View style={ui.row}>
            {layouts.map((k) => (
              <Chip
                key={k}
                label={k}
                selected={listOf(draft.layouts).includes(k)}
                action={() => set('layouts', flip(listOf(draft.layouts), k).join(','))}
              />
            ))}
          </View>
        </View>
      )}
      {shownTags.length > 0 && (
        <View style={ui.tight}>
          <Text style={ui.label}>{t('perks')}</Text>
          <View style={ui.row}>
            <Chip
              label={l('必须有', '必須', 'Must have')}
              selected={mode === 'tags'}
              action={() => setMode('tags')}
            />
            <Chip
              label={l('最好有', 'あると嬉しい', 'Nice to have')}
              selected={mode === 'prefer'}
              action={() => setMode('prefer')}
            />
          </View>
          <Text style={ui.muted}>
            {mode === 'tags'
              ? l('没有的不显示', 'ない物件は非表示', 'Hides homes without it')
              : l('有的排前面，没有的也显示', 'ある物件を上位に', 'Only moves homes up')}
          </Text>
          <View style={ui.row}>
            {shownTags.map((x) => {
              const on = marked(x)
              return (
                <Chip
                  key={x}
                  label={(on === 'prefer' ? '☆ ' : '') + t(x)}
                  selected={!!on}
                  action={() => {
                    if (on) set(on, flip(listOf(draft[on]), x).join(','))
                    else set(mode, [...listOf(draft[mode]), x].join(','))
                  }}
                />
              )
            })}
          </View>
        </View>
      )}
      {visible(l('省钱 免礼金 免押金', 'お得 礼金 敷金', 'savings')) && (
        <Choice
          label={l('省钱程度', 'お得度', 'Savings')}
          value={draft.saveMin ?? ''}
          options={[
            ...[1, 2, 3].map((v) => ({ v: String(v), name: saveText(v, lang) })),
            { v: '', name: t('any') },
          ]}
          set={(v) => set('saveMin', v)}
        />
      )}
      {visible(l('多久内确认过空房', '空室確認日', 'Vacancy confirmed')) && (
        <Choice
          label={l('多久内确认过空房', '空室確認日', 'Vacancy confirmed')}
          value={draft.freshDays ?? ''}
          options={[
            ...[1, 3, 7].map((d) => ({
              v: String(d),
              name: l(d + ' 天内', d + '日以内', 'Within ' + d + ' day(s)'),
            })),
            { v: '', name: t('any') },
          ]}
          set={(v) => set('freshDays', v)}
        />
      )}
      {text('q', l('房名或地址', '物件名・住所', 'Listing or address'))}
      {text('area', t('areaName'))}
      <Button
        icon="globe-outline"
        mode="link"
        label={t('lang')}
        action={() => {
          close()
          showLanguage()
        }}
      />
    </Sheet>
  )
}
export function NativeAtlasFilters(props: Props) {
  const { panel, params, sorts, change, close } = props
  const { t } = useApp()
  if (panel === 'search') return <PlaceSearch {...props} />
  if (panel === 'rentMax' || panel === 'initialMax') return <MoneyPane {...props} field={panel} />
  if (panel === 'trip') return <TripPane {...props} />
  if (panel === 'moveIn') return <MoveInPane {...props} />
  if (panel === 'who') return <WhoPane {...props} />
  if (panel === 'sort')
    return (
      <Sheet title={t('sort')} close={close}>
        <Choice
          label={t('sort')}
          value={params.get('sort') || 'recommended'}
          options={Object.entries(sorts).map(([v, name]) => ({ v, name }))}
          set={(sort) => {
            change({ sort })
            close()
          }}
        />
      </Sheet>
    )
  return <More {...props} />
}
