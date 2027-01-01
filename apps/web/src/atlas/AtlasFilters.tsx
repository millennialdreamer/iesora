import { AreaGuide } from '../Areas'
import { SiteLink } from '../sitePaths'
import { useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Clock3,
  Compass,
  GraduationCap,
  List,
  Map as MapIcon,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  TrainFront,
  UserRoundCheck,
  X,
  Check,
} from 'lucide-react'
import {
  availableText,
  emptyProfile,
  filterChips,
  findPlaces,
  findStops,
  foldText,
  jstDate,
  neededTags,
  parseWish,
  pick,
  profileWords,
  saveText,
  tags,
  layouts,
  languages,
  type Lang,
  type Profile,
  localized,
  yen,
  type Station,
  type School,
  type Tag,
} from '@iesora/shared'
import { Dialog, go, useShell } from '../state'
import { saveDevice, useDeviceStore } from '../device'
import { atlasCopy, countLabel, shortYen } from './copy'
import { numberOf, searchKeys, type Change, type Patch } from './query'

type Money = 'rentMax' | 'initialMax'
type Panel = 'search' | 'all' | Money | 'trip' | 'moveIn' | 'who'
export type Count = (patch: Patch) => { all: number; fit: number }
type Filters = {
  params: URLSearchParams
  school?: School
  station?: Station
  schools: School[]
  stations: Station[]
  change: Change
  count: Count
  list: boolean
}
const options: Record<Money, number[]> = {
  rentMax: [60000, 70000, 80000, 90000, 100000, 120000],
  initialMax: [200000, 250000, 270000, 300000, 350000, 400000],
}
const empty = () => go('/rent?view=map')
const cleared = () => Object.fromEntries(searchKeys.map((k) => [k, '']))
const ShowButton = ({ n, disabled }: { n: number; disabled?: boolean }) => {
  const { lang } = useShell()
  return (
    <button className="at-cta" disabled={disabled} aria-live="polite">
      <Search size={16} />
      <span className="lk-tick" key={n}>
        {pick(lang)('看 ' + n + ' 套', n + '件を見る', 'Show ' + countLabel(n, lang))}
      </span>
    </button>
  )
}
function SearchArea({
  schools,
  stations,
  params,
  change,
  count,
  close,
  onlySchool,
}: Filters & { close: () => void; onlySchool: boolean }) {
  const { lang, t } = useShell()
  const c = atlasCopy(lang),
    { l } = c
  const { recent } = useDeviceStore()
  const [query, set] = useState(params.get('q') || '')
  const [guiding, guide] = useState(false)
  const list = <T extends School | Station>(all: T[]) => (query.trim() ? findPlaces(all, query) : all)
  const found = { schools: list(schools), stations: list(stations) }
  const wish = useMemo(
    () => (onlySchool || query.trim().length < 2 ? undefined : parseWish(query, { schools, stations })),
    [onlySchool, query, schools, stations],
  )
  const chips = wish
    ? filterChips(new URLSearchParams(wish.patch), { schools, stations }, lang).filter((x) => x.label)
    : []
  // A bare place name is a place, not a sentence.
  const sentence =
    chips.length > 1 || (chips.length === 1 && !/^(schoolId|stationId|to)/.test(chips[0]!.key))
  const stops =
    onlySchool || !query.trim()
      ? []
      : findStops(query).filter((s) => !stations.some((x) => foldText(x.nameJa) === foldText(s.ja)))
  const remember = (q: string) => {
    if (q.trim())
      saveDevice((d) => ({ recent: [q.trim(), ...d.recent.filter((x) => x !== q.trim())].slice(0, 6) }))
  }
  function choose(s: Station | School) {
    const isSchool = 'propertyCount' in s
    change({
      q: '',
      area: '',
      to: '',
      schoolId: isSchool ? s.id : '',
      stationId: isSchool ? '' : s.id,
      box: '',
      poly: '',
      sort: 'recommended',
      campusMax: isSchool ? params.get('campusMax') || '' : '',
    })
    remember(localized(s, lang))
    close()
  }
  const apply = (patch: Record<string, string>, text: string) => {
    change({ ...cleared(), ...patch })
    remember(text)
    close()
  }
  const search = (text = query) => {
    const q = foldText(text)
    const exact = [...schools, ...(onlySchool ? [] : stations)].find((s) =>
      [localized(s, lang), s.nameZh, s.nameJa, s.nameKana].map(foldText).includes(q),
    )
    if (exact) return choose(exact)
    if (onlySchool) return found.schools[0] && choose(found.schools[0])
    const r = parseWish(text, { schools, stations })
    if (Object.keys(r.patch).length) return apply(r.patch, text)
    const only = findPlaces([...schools, ...stations], text)
    if (only.length === 1) return choose(only[0]!)
    apply({ q: text.trim() }, text)
  }
  const place = (s: School | Station, isSchool: boolean) => (
    <button type="button" className="at-place" key={s.id} onClick={() => choose(s)}>
      {isSchool ? <GraduationCap /> : <TrainFront />}
      <b>{localized(s, lang)}</b>
      <span>{lang === 'ja' ? s.nameKana : s.nameJa}</span>
      <ChevronRight size={16} />
    </button>
  )
  const examples = [
    l(
      '早稻田附近，月付8万内，不要保证人',
      '早稲田、家賃8万円以下、保証人不要',
      'near Waseda under 80000 yen no guarantor',
    ),
    l('到新宿40分钟，1K，3月入住', '新宿駅まで40分、1K、3月入居', 'to Shinjuku 40 min, 1K'),
    l(
      '东大30分钟，最多换乘1次，免礼金',
      '東大まで30分、乗換1回、礼金なし',
      'UTokyo 30 min, 1 transfer, no key money',
    ),
  ]
  return (
    <div className="at-search-area">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          search()
        }}
      >
        <label>
          <Search size={18} />
          <input
            autoFocus
            maxLength={120}
            type="search"
            value={query}
            aria-label={c.search}
            placeholder={onlySchool ? c.selectSchool : c.wish}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <button className="at-cta">{t('search')}</button>
      </form>
      {wish && sentence && (
        <button type="button" className="at-wish" onClick={() => apply(wish.patch, query)}>
          <Sparkles size={18} />
          <span>
            <small>{l('按这些条件找', 'この条件で探す', 'Search with')}</small>
            <span className="at-wish-chips">
              {chips.map((x) => (
                <i key={x.key}>{x.label}</i>
              ))}
            </span>
            {wish.rest && (
              <small>
                {l('没用上：', '未使用：', 'Not used: ')}
                {wish.rest}
              </small>
            )}
          </span>
          <b>{countLabel(count({ ...cleared(), ...wish.patch }).fit, lang)}</b>
        </button>
      )}
      {!query && !onlySchool && (
        <div className="at-try">
          <button type="button" className="at-guide" onClick={() => guide(true)}>
            <Compass size={18} />
            {l(
              '不知道住哪？帮我选一带',
              'エリアが決まらない方へ',
              'Not sure where to live? Let us suggest',
            )}
          </button>
          {guiding && (
            <AreaGuide
              schools={schools}
              schoolId={params.get('schoolId') ?? undefined}
              count={(patch) => count({ ...cleared(), ...patch })}
              apply={(patch) => {
                change({ ...cleared(), ...patch })
                close()
              }}
              close={() => guide(false)}
            />
          )}
          {recent.length > 0 && (
            <>
              <h3>{l('最近找过', '最近の検索', 'Recent')}</h3>
              {recent.map((x) => (
                <button type="button" key={x} onClick={() => search(x)}>
                  <Clock3 size={14} />
                  {x}
                </button>
              ))}
            </>
          )}
          <h3>{l('可以这样说', '入力例', 'Try saying')}</h3>
          {examples.map((x) => (
            <button type="button" key={x} onClick={() => set(x)}>
              <Sparkles size={14} />
              {x}
            </button>
          ))}
        </div>
      )}
      {found.schools.length > 0 && (
        <div>
          <h3>{t('school')}</h3>
          {found.schools.slice(0, query || onlySchool ? 12 : 6).map((s) => place(s, true))}
        </div>
      )}
      {!onlySchool && found.stations.length > 0 && (
        <div>
          <h3>{t('station')}</h3>
          {found.stations.slice(0, query ? 12 : 6).map((s) => place(s, false))}
        </div>
      )}
      {stops.length > 0 && (
        <div>
          <h3>{l('坐车能到的车站', '電車で通える駅', 'Commute to a station')}</h3>
          {stops.map((s) => (
            <button
              type="button"
              className="at-place"
              key={s.ja}
              onClick={() => apply({ to: s.ja, tripMax: '30' }, s.ja)}
            >
              <TrainFront />
              <b>{s.ja}</b>
              <span>{l('30 分钟内的房', '30分以内の物件', 'homes within 30 min')}</span>
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
      )}
      {query && !sentence && !found.schools.length && !found.stations.length && !stops.length && (
        <p>
          {l(
            '没有找到叫这个名字的学校或车站。按搜索会去找名字或地址里有它的房源。',
            '該当する学校・駅がありません。検索すると物件名と住所から探します。',
            'No campus or station by that name. Search looks in listing names and addresses.',
          )}
        </p>
      )}
    </div>
  )
}
/** How many homes sit at each price. Drag the limit and the button below keeps count. */
function PriceCurve({
  field,
  value,
  set,
  count,
}: {
  field: Money
  value: string
  set: (v: string) => void
  count: Count
}) {
  const { lang } = useShell()
  const [low, high, step] = field === 'rentMax' ? [40000, 160000, 5000] : [100000, 600000, 25000]
  const bars = useMemo(() => {
    const marks = Array.from({ length: (high - low) / step + 1 }, (_, i) => low + i * step)
    const upTo = marks.map((v) => count({ [field]: String(v) }).fit)
    return marks.map((v, i) => ({ v, n: upTo[i]! - (upTo[i - 1] ?? 0) }))
    // The curve shows all homes under the other filters, so it is worked out once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [field])
  const top = Math.max(1, ...bars.map((b) => b.n))
  const now = Number(value) || high
  return (
    <div className="lk-curve">
      <p>
        {pick(lang)('最多', '上限', 'Up to')}{' '}
        <b>{value ? yen(now) : pick(lang)('不限', '指定なし', 'any')}</b>
      </p>
      <div aria-hidden="true">
        {bars.map((b) => (
          <i
            key={b.v}
            className={b.v <= now ? 'in' : ''}
            style={{ height: Math.max(3, (b.n / top) * 100) + '%' }}
          />
        ))}
      </div>
      <input
        type="range"
        min={low}
        max={high}
        step={step}
        value={Math.min(high, Math.max(low, now))}
        aria-label={pick(lang)('价格上限', '上限額', 'Price limit')}
        aria-valuetext={yen(now)}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  )
}
function OptionPane({
  field,
  value,
  apply,
  count,
}: {
  field: Money
  value?: number
  apply: (v: string) => void
  count: Count
}) {
  const { lang, t } = useShell()
  const c = atlasCopy(lang)
  const [draft, set] = useState(value === undefined ? '' : String(value))
  return (
    <div className="at-custom">
      <PriceCurve field={field} value={draft} set={set} count={count} />
      <div className="at-options">
        {options[field].map((v) => (
          <button type="button" key={v} aria-pressed={v === value} onClick={() => apply(String(v))}>
            {yen(v)} {v === value && <Check size={15} />}
            <small>{countLabel(count({ [field]: v }).fit, lang)}</small>
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          apply(draft)
        }}
      >
        <label>
          {c.l('自定义上限（日元）', '上限額（円）', 'Custom limit (JPY)')}
          <input
            type="number"
            name="max"
            min={0}
            step={1}
            max={100000000}
            inputMode="numeric"
            value={draft}
            onChange={(e) => set(e.target.value)}
            placeholder={t('any')}
          />
        </label>
        <div className="at-dialog-foot">
          <button type="button" className="at-plain" onClick={() => apply('')}>
            {t('any')}
          </button>
          <ShowButton n={count({ [field]: draft }).fit} />
        </div>
      </form>
      <p>{c.feeNote}</p>
    </div>
  )
}
function Choice<T extends string | number>({
  label,
  value,
  options: list,
  set,
}: {
  label: string
  value: T | undefined
  options: { v: T; name: string; n?: number }[]
  set: (v: T) => void
}) {
  const { lang } = useShell()
  return (
    <fieldset className="at-choice">
      <legend>{label}</legend>
      <div>
        {list.map(({ v, name, n }) => (
          <button type="button" key={String(v)} aria-pressed={v === value} onClick={() => set(v)}>
            {name}
            {n !== undefined && <small>{countLabel(n, lang)}</small>}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
function TripPane({
  params,
  apply,
  count,
}: {
  params: URLSearchParams
  apply: (p: Patch) => void
  count: Count
}) {
  const { lang, t } = useShell()
  const { l } = atlasCopy(lang)
  const [walk, setWalk] = useState(!!params.get('campusMax') && !params.get('tripMax'))
  const [minutes, setMinutes] = useState(params.get(walk ? 'campusMax' : 'tripMax') ?? '')
  const [change, setChange] = useState(params.get('transferMax') ?? '')
  const patch = (m = minutes, x = change): Patch =>
    walk ? { campusMax: m, tripMax: '', transferMax: '' } : { campusMax: '', tripMax: m, transferMax: x }
  const steps = walk ? [5, 10, 15, 20, 30] : [15, 20, 30, 40, 50, 60]
  return (
    <form
      className="at-custom"
      onSubmit={(e) => {
        e.preventDefault()
        apply(patch())
      }}
    >
      <Choice
        label={l('怎么去学校', '通学手段', 'How you get there')}
        value={walk ? 'walk' : 'rail'}
        options={[
          {
            v: 'rail',
            name: l('坐车或走路，取快的', '電車・徒歩の速い方', 'Train or walk, whichever is faster'),
          },
          { v: 'walk', name: l('只走路', '徒歩のみ', 'Walk only') },
        ]}
        set={(v) => {
          setWalk(v === 'walk')
          setMinutes('')
        }}
      />
      <Choice
        label={l('从家门到校门', '玄関から校門まで', 'Door to door')}
        value={minutes}
        options={[
          ...steps.map((v) => ({
            v: String(v),
            name: l(v + ' 分钟内', v + '分以内', '≤ ' + v + ' min'),
            n: count(patch(String(v))).fit,
          })),
          { v: '', name: t('any') },
        ]}
        set={setMinutes}
      />
      {!walk && (
        <Choice
          label={l('换乘', '乗換', 'Transfers')}
          value={change}
          options={[
            { v: '0', name: l('不换乘', 'なし', 'Direct'), n: count(patch(minutes, '0')).fit },
            { v: '1', name: l('最多 1 次', '1回まで', 'Up to 1'), n: count(patch(minutes, '1')).fit },
            { v: '', name: t('any') },
          ]}
          set={setChange}
        />
      )}
      <label>
        {l('自定义分钟数', '時間を入力', 'Custom minutes')}
        <input
          type="number"
          min={1}
          max={240}
          inputMode="numeric"
          value={minutes}
          placeholder={t('any')}
          onChange={(e) => setMinutes(e.target.value)}
        />
      </label>
      <div className="at-dialog-foot">
        <button type="button" className="at-plain" onClick={() => apply(patch('', ''))}>
          {t('any')}
        </button>
        <ShowButton n={count(patch()).fit} />
      </div>
      <p>
        {l(
          '按站间距离估算，含走路、等车和换乘的时间，早高峰会更久。出发前请再查一次路线。',
          '駅間距離からの目安です（徒歩・待ち時間・乗換を含む）。ラッシュ時は長くなります。',
          'Estimated from station distances, including walking, waiting and changes. Rush hour takes longer.',
        )}
      </p>
    </form>
  )
}
function MoveInPane({ value, apply, count }: { value: string; apply: (p: Patch) => void; count: Count }) {
  const { lang, t } = useShell()
  const { l } = atlasCopy(lang)
  const today = jstDate(),
    year = Number(today.slice(0, 4))
  const [date, set] = useState(value)
  const coming = ['03-25', '04-01', '09-20', '10-01']
    .map((d) => (year + '-' + d >= today ? year : year + 1) + '-' + d)
    .sort()
  const show = (d: string) => {
    const [, m, day] = d.split('-').map(Number)
    return lang === 'en' ? m + '/' + day : m + '月' + day + '日'
  }
  return (
    <form
      className="at-custom"
      onSubmit={(e) => {
        e.preventDefault()
        apply({ moveIn: date })
      }}
    >
      <Choice
        label={l('最晚哪天能搬进去', 'いつまでに入居したいか', 'Ready to move in by')}
        value={date}
        options={[
          { v: today, name: l('现在就能', '今すぐ', 'Now'), n: count({ moveIn: today }).fit },
          ...coming.map((d) => ({ v: d, name: show(d), n: count({ moveIn: d }).fit })),
          { v: '', name: t('any') },
        ]}
        set={set}
      />
      <label>
        {l('选别的日期', '日付を選ぶ', 'Another date')}
        <input type="date" min={today} value={date} onChange={(e) => set(e.target.value)} />
      </label>
      <div className="at-dialog-foot">
        <button type="button" className="at-plain" onClick={() => apply({ moveIn: '' })}>
          {t('any')}
        </button>
        <ShowButton n={count({ moveIn: date }).fit} />
      </div>
    </form>
  )
}
export function ProfilePane({
  need,
  apply,
  count,
}: {
  need?: boolean
  apply: (p: Patch) => void
  count?: Count
}) {
  const { lang, t } = useShell()
  const { profile } = useDeviceStore()
  const w = profileWords(lang),
    l = pick(lang)
  const [p, set] = useState<Profile>(profile ?? emptyProfile)
  const [only, setOnly] = useState(need ?? true)
  const patch = { need: only ? neededTags(p).join(',') : '' }
  return (
    <form
      className="at-custom"
      onSubmit={(e) => {
        e.preventDefault()
        saveDevice({ profile: p })
        apply(patch)
      }}
    >
      <p>{w.lead}</p>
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
      {p.japanese < 2 && <p>{w.language}</p>}
      {count && (
        <label className="at-check">
          <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />
          {w.only}
        </label>
      )}
      <div className="at-dialog-foot">
        {profile && (
          <button
            type="button"
            className="at-plain"
            onClick={() => {
              saveDevice({ profile: undefined })
              apply({ need: '' })
            }}
          >
            {l('清空资料', '入力を消去', 'Clear answers')}
          </button>
        )}
        {count ? <ShowButton n={count(patch).fit} /> : <button className="at-cta">{t('save')}</button>}
      </div>
    </form>
  )
}
type TagState = 'must' | 'nice'
function More({
  params,
  school,
  schools,
  stations,
  change,
  count,
  close,
}: Filters & { close: () => void }) {
  const { lang, t, changeLang } = useShell()
  const c = atlasCopy(lang),
    { l } = c
  const get = (k: string) => params.get(k) || ''
  const start: Record<string, string> = {}
  for (const k of [...searchKeys, 'sort']) if (!['need', 'poly', 'box'].includes(k)) start[k] = get(k)
  start.schoolId = school?.id ?? ''
  const [draft, setDraft] = useState(start)
  const [marks, setMarks] = useState<Partial<Record<Tag, TagState>>>(() =>
    Object.fromEntries([
      ...get('prefer')
        .split(',')
        .filter(Boolean)
        .map((x) => [x, 'nice']),
      ...get('tags')
        .split(',')
        .filter(Boolean)
        .map((x) => [x, 'must']),
    ]),
  )
  const [mode, setMode] = useState<TagState>('must')
  const [warning, warn] = useState('')
  const [find, setFind] = useState('')
  const set = (k: string, v: string) => setDraft((d) => ({ ...d, [k]: v }))
  const only = (state: TagState) => tags.filter((x) => marks[x] === state).join(',')
  const values = { ...draft, tags: only('must'), prefer: only('nice') }
  const q = foldText(find)
  const visible = (...names: string[]) => !q || names.some((n) => foldText(n).includes(q))
  const number = (name: string, label: string, max = 100000000, step = 1) => (
    <input
      type="number"
      min={0}
      step={step}
      max={max}
      inputMode="numeric"
      value={draft[name] ?? ''}
      aria-label={label}
      placeholder={label}
      onChange={(e) => set(name, e.target.value)}
    />
  )
  const chosen = (draft.stationId ?? '').split(',').filter(Boolean)
  const lines = [...new Set(stations.flatMap((s) => s.lines))].sort()
  const layoutsOn = (draft.layouts ?? '').split(',').filter(Boolean)
  const sampleTags = tags.filter((x) => visible(t(x), x))
  const saving = [1, 2, 3].map((n) => ({
    v: String(n),
    name: saveText(n, lang),
    n: count({ ...values, saveMin: n }).fit,
  }))
  const rows = [
    {
      names: [t('school')],
      node: (
        <label>
          {t('school')}
          <select value={draft.schoolId} onChange={(e) => set('schoolId', e.target.value)}>
            <option value="">{t('any')}</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {localized(s, lang)}
              </option>
            ))}
          </select>
        </label>
      ),
    },
    {
      names: [c.second, t('school')],
      node: draft.schoolId ? (
        <label>
          {c.second}
          <select value={draft.school2} onChange={(e) => set('school2', e.target.value)}>
            <option value="">{l('不选', '選択しない', 'None')}</option>
            {schools
              .filter((s) => s.id !== draft.schoolId)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {localized(s, lang)}
                </option>
              ))}
          </select>
        </label>
      ) : null,
    },
    {
      names: [t('station'), l('线路', '路線', 'line')],
      node: (
        <div className="at-multi">
          <label>
            {t('station')}
            <select
              value=""
              onChange={(e) =>
                e.target.value && set('stationId', [...new Set([...chosen, e.target.value])].join(','))
              }
            >
              <option value="">
                {chosen.length ? l('再加一个车站', '駅を追加', 'Add a station') : t('any')}
              </option>
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {localized(s, lang)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l('或者一整条线', '路線ごと', 'Or a whole line')}
            <select
              value=""
              onChange={(e) =>
                e.target.value &&
                set(
                  'stationId',
                  [
                    ...new Set([
                      ...chosen,
                      ...stations.filter((s) => s.lines.includes(e.target.value)).map((s) => s.id),
                    ]),
                  ].join(','),
                )
              }
            >
              <option value="">{t('any')}</option>
              {lines.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {chosen.length > 0 && (
            <div className="at-picked">
              {chosen.map((id) => {
                const s = stations.find((x) => x.id === id)
                return (
                  s && (
                    <button
                      type="button"
                      key={id}
                      onClick={() => set('stationId', chosen.filter((x) => x !== id).join(','))}
                    >
                      {localized(s, lang)} <X size={12} />
                    </button>
                  )
                )
              })}
            </div>
          )}
        </div>
      ),
    },
    {
      names: [c.trip, l('通勤 电车', '通勤 電車', 'commute')],
      node: (
        <label>
          {c.trip} ({c.min.trim()})
          {draft.schoolId || draft.to ? (
            number('tripMax', c.trip, 240)
          ) : (
            <input disabled readOnly value="" placeholder={c.selectSchool} />
          )}
        </label>
      ),
    },
    {
      names: [c.campus],
      node: draft.schoolId ? (
        <label>
          {c.campus} ({c.min.trim()}){number('campusMax', c.campus, 240)}
        </label>
      ) : null,
    },
    {
      names: [t('walkMax'), t('station')],
      node: (
        <label>
          {t('walkMax')}
          {number('walkMax', t('walkMax'), 60)}
        </label>
      ),
    },
    {
      names: [c.monthly, l('房租 租金', '家賃', 'rent')],
      node: (
        <label>
          {c.monthly} · {c.mgmt} (¥)
          <span>
            {number('rentMin', t('min'))}–{number('rentMax', t('max'))}
          </span>
        </label>
      ),
    },
    {
      names: [c.initial],
      node: (
        <label>
          {c.initial} (¥){number('initialMax', c.initial)}
        </label>
      ),
    },
    {
      names: [c.moveIn, l('日期', '日付', 'date')],
      node: (
        <label>
          {c.moveIn}
          <input type="date" value={draft.moveIn} onChange={(e) => set('moveIn', e.target.value)} />
        </label>
      ),
    },
    {
      names: [t('area'), l('平米 大小', '広さ', 'size')],
      node: (
        <label>
          {t('area')} (m²)
          <span>
            {number('sizeMin', t('min'), 300, 0.1)}–{number('sizeMax', t('max'), 300, 0.1)}
          </span>
        </label>
      ),
    },
    {
      names: [t('areaName')],
      node: (
        <label>
          {t('areaName')}
          <input
            value={draft.area}
            onChange={(e) => set('area', e.target.value)}
            maxLength={100}
            placeholder={t('any')}
          />
        </label>
      ),
    },
    {
      names: [c.keyword],
      node: (
        <label>
          {c.keyword}
          <input
            type="search"
            value={draft.q}
            onChange={(e) => set('q', e.target.value)}
            maxLength={120}
            placeholder={t('any')}
          />
        </label>
      ),
    },
    {
      names: [c.freshness, l('空房', '空室', 'vacancy')],
      node: (
        <label>
          {c.freshness}
          <select value={draft.freshDays} onChange={(e) => set('freshDays', e.target.value)}>
            <option value="">{t('any')}</option>
            {[1, 3, 7].map((d) => (
              <option key={d} value={d}>
                {l(d + ' 天内', d + '日以内', 'Within ' + d + ' day(s)')}
              </option>
            ))}
          </select>
        </label>
      ),
    },
  ].filter((r) => r.node && visible(...r.names))
  return (
    <form
      className="at-advanced"
      onSubmit={(e) => {
        e.preventDefault()
        for (const field of ['rent', 'size']) {
          const min = draft[field + 'Min'],
            max = draft[field + 'Max']
          if (min && max && Number(min) > Number(max)) {
            warn(c.budgetError)
            return
          }
        }
        change(values)
        close()
      }}
    >
      <label className="at-find-filter">
        <Search size={16} />
        <input
          type="search"
          value={find}
          onChange={(e) => setFind(e.target.value)}
          aria-label={l('在筛选里找', '条件を検索', 'Find a filter')}
          placeholder={l(
            '找条件，比如：宠物、面积、换锁',
            '条件を検索（例：ペット、広さ）',
            'Find a filter: pets, size…',
          )}
        />
      </label>
      <label className="at-lang-small">
        {t('language')}
        <select value={lang} onChange={(event) => changeLang(event.target.value as Lang)}>
          {Object.entries(languages).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <div className="at-fields">
        {rows.map((r) => (
          <div key={r.names.join()}>{r.node}</div>
        ))}
      </div>
      {visible(t('layout'), ...layouts) && (
        <fieldset>
          <legend>{t('layout')}</legend>
          <div>
            {layouts.map((v) => (
              <label key={v}>
                <input
                  type="checkbox"
                  checked={layoutsOn.includes(v)}
                  onChange={() =>
                    set(
                      'layouts',
                      (layoutsOn.includes(v) ? layoutsOn.filter((x) => x !== v) : [...layoutsOn, v]).join(
                        ',',
                      ),
                    )
                  }
                />
                <span>{v}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {sampleTags.length > 0 && (
        <fieldset>
          <legend>{t('perks')}</legend>
          <div className="at-mode" role="group">
            <button type="button" aria-pressed={mode === 'must'} onClick={() => setMode('must')}>
              <Check size={14} />
              {l('必须有', '必須', 'Must have')}
            </button>
            <button type="button" aria-pressed={mode === 'nice'} onClick={() => setMode('nice')}>
              <Star size={14} />
              {l('最好有', 'あると嬉しい', 'Nice to have')}
            </button>
            <small>
              {mode === 'must'
                ? l('没有的不显示', 'ない物件は非表示', 'Hides homes without it')
                : l('有的排前面，没有的也显示', 'ある物件を上位に', 'Only moves homes up')}
            </small>
          </div>
          <div>
            {sampleTags.map((v) => (
              <label key={v} className={marks[v] === 'nice' ? 'nice' : ''}>
                <input
                  type="checkbox"
                  checked={!!marks[v]}
                  onChange={() => setMarks((m) => ({ ...m, [v]: m[v] ? undefined : mode }))}
                />
                <span>
                  {marks[v] === 'nice' && <Star size={12} />}
                  {t(v)}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {visible(l('省钱 免礼金 免押金', 'お得 礼金 敷金', 'savings')) && (
        <Choice
          label={l(
            '省钱程度：免礼金、免押金、免中介费，各算一颗星',
            'お得度：礼金・敷金・仲介手数料なしで各★1',
            'Savings: one star each for no key money, deposit or agency fee',
          )}
          value={draft.saveMin ?? ''}
          options={[...saving, { v: '', name: t('any') }]}
          set={(v) => set('saveMin', v)}
        />
      )}
      {!rows.length && !sampleTags.length && (
        <p>{l('没有这个条件', '該当する条件がありません', 'No such filter')}</p>
      )}
      {warning && <p role="alert">{warning}</p>}
      <div className="at-dialog-foot">
        <button
          type="button"
          className="at-plain"
          onClick={() => {
            close()
            empty()
          }}
        >
          {t('reset')}
        </button>
        <ShowButton n={count(values).fit} />
      </div>
    </form>
  )
}
export function AtlasFilters(props: Filters) {
  const { school, station, params, change, count, list } = props
  const { lang, t } = useShell()
  const { profile } = useDeviceStore()
  const c = atlasCopy(lang),
    w = profileWords(lang)
  const [panel, open] = useState<Panel>()
  const pendingCampus = useRef(false)
  const title: Record<Panel, string> = {
    search: c.search,
    all: c.advanced,
    rentMax: c.monthly,
    initialMax: c.initial,
    trip: c.trip,
    moveIn: c.moveIn,
    who: w.title,
  }
  const target = params.get('to')
  const location = school || station
  const stationCount = (params.get('stationId') ?? '').split(',').filter(Boolean).length
  const more =
    stationCount > 1
      ? c.l(' 等 ' + stationCount + ' 站', 'ほか' + (stationCount - 1) + '駅', ' +' + (stationCount - 1))
      : ''
  const extra =
    [
      'tags',
      'prefer',
      'layouts',
      'walkMax',
      'area',
      'sizeMin',
      'sizeMax',
      'rentMin',
      'saveMin',
      'freshDays',
      'school2',
    ].filter((k) => params.get(k)).length + Number(!!(station && school))
  const active = !!(location || target || params.get('q') || params.get('area'))
  const close = () => {
    open(undefined)
    pendingCampus.current = false
  }
  const applied = (p: Patch) => {
    change(p)
    close()
  }
  const money = (field: Money) => {
    const v = numberOf(params.get(field))
    return {
      v,
      text: v === undefined ? undefined : shortYen(v, lang),
      full: v === undefined ? t('any') : yen(v),
    }
  }
  const trip = params.get('tripMax') || params.get('campusMax'),
    direct = params.get('transferMax') === '0'
  const date = params.get('moveIn')
  const pills: { key: Panel; short: string; text?: string; full: string; act?: () => void }[] = [
    { key: 'rentMax', short: c.monthly, ...money('rentMax') },
    { key: 'initialMax', short: c.shortInitial, ...money('initialMax') },
    {
      key: 'trip',
      short: c.to,
      text: trip ? trip + c.min : direct ? c.l('不换乘', '乗換なし', 'Direct') : undefined,
      full: trip ? trip + c.min : t('any'),
      act: () => {
        if (!school && !target) {
          pendingCampus.current = true
          open('search')
        } else open('trip')
      },
    },
    {
      key: 'moveIn',
      short: c.moveIn,
      text: date
        ? availableText({ availableFrom: date }, lang).replace(/起可入住|から入居可|From /, '')
        : undefined,
      full: date || t('any'),
    },
    {
      key: 'who',
      short: w.title,
      text: params.get('need') ? c.l('已开', 'オン', 'On') : undefined,
      full: params.get('need') ? w.only : t('any'),
    },
  ]
  return (
    <div className="at-filterbar">
      <div className="at-selector">
        <SiteLink className="at-back" aria-label={t('home')} href="/">
          <ArrowLeft size={19} />
        </SiteLink>
        <button className="at-location" onClick={() => open('search')}>
          {school ? (
            <GraduationCap size={21} />
          ) : station || target ? (
            <TrainFront size={18} />
          ) : (
            <Search size={18} />
          )}
          <span>
            {school && station
              ? localized(school, lang) + ' · ' + localized(station, lang) + more
              : location
                ? localized(location, lang) + (station ? more : '')
                : target
                  ? c.l('到 ' + target, target + 'まで', 'To ' + target)
                  : params.get('q') || params.get('area') || c.wishShort}
          </span>
          {active && <Search className="at-find" size={17} />}
        </button>
        {active && (
          <button
            className="at-del-place"
            title={c.clear}
            aria-label={c.clear}
            onClick={() =>
              change({ schoolId: '', school2: '', stationId: '', to: '', q: '', area: '', box: '' })
            }
          >
            <X size={16} />
          </button>
        )}
      </div>
      <div className="at-limits">
        {pills.map((x) => (
          <button
            key={x.key}
            type="button"
            aria-label={title[x.key] + ' ' + x.full}
            className={'at-limit at-pill-' + x.key}
            data-on={x.text !== undefined}
            onClick={x.act ?? (() => open(x.key))}
          >
            {x.key === 'moveIn' ? (
              <CalendarDays size={15} className="at-wide" />
            ) : x.key === 'who' ? (
              <UserRoundCheck size={15} />
            ) : null}
            <span>{x.short}</span>
            {x.text && <b>{x.text}</b>}
            <ChevronDown className="at-wide" size={14} />
          </button>
        ))}
      </div>
      <button type="button" className="at-more" aria-label={c.advanced} onClick={() => open('all')}>
        <SlidersHorizontal size={18} />
        <span>{c.advanced}</span>
        {extra > 0 && <b>{extra}</b>}
      </button>
      <div className="at-views">
        <button type="button" onClick={() => change({ view: 'map' })} aria-pressed={!list}>
          <MapIcon size={17} />
          <span>{c.both}</span>
        </button>
        <button type="button" onClick={() => change({ view: 'list' })} aria-pressed={list}>
          <List size={17} />
          <span>{t('list')}</span>
        </button>
      </div>
      {panel && (
        <Dialog
          title={panel === 'search' && pendingCampus.current ? c.selectSchool : title[panel]}
          close={close}
          wide={panel === 'all'}
        >
          {panel === 'search' ? (
            <SearchArea
              {...props}
              onlySchool={pendingCampus.current}
              close={() => {
                const next = pendingCampus.current
                close()
                if (next) open('trip')
              }}
            />
          ) : panel === 'all' ? (
            <More {...props} close={close} />
          ) : panel === 'trip' ? (
            <TripPane params={params} count={count} apply={applied} />
          ) : panel === 'moveIn' ? (
            <MoveInPane value={date ?? ''} count={count} apply={applied} />
          ) : panel === 'who' ? (
            <ProfilePane need={profile ? !!params.get('need') : true} count={count} apply={applied} />
          ) : (
            <OptionPane
              field={panel}
              value={money(panel).v}
              count={count}
              apply={(value) => applied({ [panel]: value })}
            />
          )}
        </Dialog>
      )}
    </div>
  )
}
