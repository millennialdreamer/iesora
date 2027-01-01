import { useDeferredValue, useMemo, useState } from 'react'
import {
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  Flag,
  GraduationCap,
  Search,
  TrainFront,
  Trash2,
  X,
  Wallet,
  Route,
  House,
  Sun,
  Trees,
  KeyRound,
  MapPin,
  Plus,
} from 'lucide-react'
import {
  jstDate,
  choosePin,
  pick,
  searchPins,
  typedSearch,
  addStop,
  updateStop,
  exactHomes,
  chooseValue,
  chooseNumber,
  chooseCriterion,
  fieldError,
  finderPreferences,
  spotlightSchema,
  changeLabel,
  filterSections,
  travelTabs,
  travelTab,
  inTravelTab,
  quickHighlights,
  type TravelPanel,
  sectionSummary,
  selectedValues,
  visibleOptions,
  tripsOf,
  primaryDestination,
  withoutDestination,
  preferenceCount,
  filterSummary,
  type Property,
  type Catalog,
  type DestinationPin,
  type Preferences,
  type OptionBlock,
  type SectionKey,
} from '@iesora/shared'
import { Dialog, useShell } from '../state'
import { saveDevice, useDeviceStore } from '../device'
import './filters.css'
export type Choose = (p: Preferences) => void
export function Places({
  catalog,
  initial,
  close,
  apply,
}: {
  catalog: Catalog
  initial: Preferences
  close: () => void
  apply: Choose
}) {
  const { lang } = useShell(),
    l = pick(lang),
    { pins = [] } = useDeviceStore()
  const [q, set] = useState(initial.text ?? '')
  const [all, showAll] = useState(false)
  const matches =
    !q && all
      ? catalog.schools.map((p) => ({ ...choosePin(p, lang), school: true }))
      : searchPins(catalog, q, lang)
  const choose = (target: DestinationPin) => apply(primaryDestination(initial, target))
  return (
    <Dialog title={l('想住在哪里？', '住みたいエリア', 'Where to live?')} close={close}>
      <div className="iv-picker">
        <form
          className="iv-query"
          onSubmit={(e) => {
            e.preventDefault()
            apply(typedSearch(catalog, q, lang, initial))
          }}
        >
          <Search size={19} />
          <input
            autoFocus
            maxLength={120}
            placeholder={l('学校、车站、区域', '学校・駅・エリア', 'School, station or area')}
            value={q}
            onChange={(e) => set(e.target.value)}
          />
          <button aria-label={l('搜索', '検索', 'Search')}>
            <ArrowRight />
          </button>
        </form>
        {!q && (
          <small>
            {l(
              '也可以直接输入「到新宿30分钟直达 8万以内」',
              '例「新宿まで30分 直通 8万円以内」',
              'Try “to Shinjuku 30 min direct 80k”',
            )}
          </small>
        )}
        {!!initial.target && (
          <button
            className="iv-clear"
            onClick={() => apply(withoutDestination(initial, initial.target!.id))}
          >
            <X size={16} />
            {initial.target.name}
          </button>
        )}
        {!q && pins.length > 0 && (
          <>
            <h3>{l('我的标记', 'ピン留めした場所', 'Pinned places')}</h3>
            {pins.map((p) => (
              <div className="iv-pinrow" key={p.id}>
                <button onClick={() => choose(p)}>
                  <Flag size={18} />
                  {p.name}
                </button>
                <button
                  aria-label={l('删除', '削除', 'Remove') + p.name}
                  onClick={() => {
                    saveDevice((d) => ({
                      pins: pins.filter((x) => x.id !== p.id),
                      ...(d.spotlight?.target?.id === p.id ? { spotlight: undefined } : {}),
                    }))
                    if (tripsOf(initial).some((t) => t.target.id === p.id))
                      apply(withoutDestination(initial, p.id))
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </>
        )}
        <h3>{l('通勤目的地', '目的地', 'Commute to')}</h3>
        {matches.map(({ school, ...p }) => (
          <button className="iv-match" key={p.id} onClick={() => choose(p)}>
            {school ? <GraduationCap /> : p.id.startsWith('landmark-') ? <MapPin /> : <TrainFront />}
            {p.name}
            <small>{(initial.commute ?? 30) + l(' 分钟内', '分以内', ' min')}</small>
          </button>
        ))}
        {!!q.trim() && (
          <button className="iv-match" onClick={() => apply(typedSearch(catalog, q, lang, initial))}>
            <Building2 />
            {l('搜索房源', '物件を検索', 'Search listings')} · {q}
          </button>
        )}
        {!q && (
          <button type="button" className="iv-more" onClick={() => showAll(!all)}>
            {all ? l('收起', '閉じる', 'Less') : l('查看所有学校', '全学校を見る', 'All schools')}{' '}
            <ChevronDown size={15} />
          </button>
        )}
      </div>
    </Dialog>
  )
}

export function PinEditor({
  point,
  close,
  choose,
}: {
  point: { lat: number; lng: number }
  close: () => void
  choose: (target: DestinationPin) => void
}) {
  const { lang } = useShell(),
    l = pick(lang),
    { pins = [] } = useDeviceStore()
  const [name, edit] = useState('')
  const full = pins.length >= 20
  return (
    <Dialog title={l('标记地点', 'ピンを追加', 'Pin a place')} close={close}>
      <form
        className="iv-picker"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim() || full) return
          const target = { id: 'pin-' + Date.now(), ...point, name: name.trim() }
          saveDevice({ pins: [target, ...pins] })
          choose(target)
        }}
      >
        <label>
          {l('地点名称', '地点名', 'Place name')}
          <input
            autoFocus
            required
            maxLength={60}
            value={name}
            onChange={(e) => edit(e.target.value)}
            placeholder={l('例如，打工地点', '例：アルバイト先', 'e.g. Part-time job')}
          />
        </label>
        <p>
          {point.lat.toFixed(5)}, {point.lng.toFixed(5)}
        </p>
        <small>
          {full
            ? l(
                '已存 20 个地点，请先在搜索中删除一个。',
                '検索からピンを削除してください。',
                'Remove one of 20 pins in search first.',
              )
            : l(
                '只保存在这台设备，分享房源时不会附带。',
                '端末にのみ保存し、共有リンクには含めません。',
                'Kept on this device. Excluded from shared links.',
              )}
        </small>
        <button className="iv-primary" disabled={full || !name.trim()}>
          {l('保存并按通勤找房', '保存して検索', 'Save & search by commute')}
        </button>
      </form>
    </Dialog>
  )
}

type Edit = { f: Preferences; set: Choose; single: boolean }
const icons = { cost: Wallet, travel: Route, rooms: House, sun: Sun, nearby: Trees, terms: KeyRound }

function Choices({ g, f, set, single }: { g: OptionBlock } & Edit) {
  const { lang } = useShell(),
    l = pick(lang)
  const [q, search] = useState('')
  const [all, expand] = useState(false)
  const values = selectedValues(f, g.key)
  const choices = visibleOptions(g, q, values, all)
  return (
    <div className="if-block">
      <div className="if-heading">
        <h3>{g.label}</h3>
        {!single && g.items.length > 1 && <small>{g.hint}</small>}
      </div>
      {g.search && (
        <label className="iv-query">
          <Search size={16} />
          <input
            type="search"
            placeholder={l('搜索', '検索', 'Search ') + g.label}
            aria-label={l('搜索', '検索', 'Search ') + g.label}
            value={q}
            maxLength={80}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.preventDefault()
            }}
          />
          {q && (
            <button
              type="button"
              aria-label={l('清除搜索', '検索を消す', 'Clear search')}
              onClick={() => search('')}
            >
              <X size={16} />
            </button>
          )}
        </label>
      )}
      <div className={'iv-choices' + (g.search ? ' if-options' : '')}>
        {choices.map(({ value, label, color }) => {
          const on = values.includes(value)
          return (
            <button
              key={value}
              type="button"
              aria-pressed={on}
              onClick={() => {
                set(chooseValue(f, g.key, value, single))
                if (q) search('')
              }}
            >
              {on ? <Check size={15} /> : color ? <i style={{ background: color }} /> : null}
              {label}
            </button>
          )
        })}
        {choices.length === 0 && <small>{l('没有匹配的名称', '該当なし', 'No matches')}</small>}
        {g.search && !q && g.items.length > 6 && (
          <button type="button" className="if-all" onClick={() => expand(!all)}>
            {all ? l('收起', '閉じる', 'Less') : l('全部', 'すべて', 'All') + ' ' + g.items.length}
          </button>
        )}
      </div>
    </div>
  )
}

function Commutes({ f, set, single, catalog }: Edit & { catalog: Catalog }) {
  const { lang } = useShell(),
    l = pick(lang)
  const { pins = [] } = useDeviceStore()
  const [q, query] = useState('')
  const [adding, edit] = useState(false)
  const trips = tripsOf(f)
  const results = useMemo(() => searchPins(catalog, q, lang), [catalog, q, lang])
  const available = [
    ...pins.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())),
    ...results,
  ].filter(
    (p) => !trips.some((r) => r.target.id === p.id || (r.target.lat === p.lat && r.target.lng === p.lng)),
  )
  const canAdd = trips.length < (single ? 1 : 3)
  return (
    <div className="if-block">
      <div className="if-heading">
        <h3>{l('通勤目的地', '通勤先', 'Destinations')}</h3>
        {!single && (
          <small>{l('最多 3 个，需同时满足', '3件まで・すべて必須', 'Up to 3 · all required')}</small>
        )}
      </div>
      {trips.map(({ target: t, ...rest }, i) => {
        const update = (next: typeof rest) => set(updateStop(f, i, { target: t, ...rest, ...next }, single))
        return (
          <div className="if-trip" key={t.id}>
            <div className="if-routebar">
              <b>{i + 1}</b>
              <strong>{t.name}</strong>
              <button
                type="button"
                aria-label={l('移除', '削除', 'Remove ') + t.name}
                onClick={() => set(updateStop(f, i, undefined, single))}
              >
                <X size={17} />
              </button>
            </div>
            <div className="iv-pair">
              <label>
                {l('最长通勤', '所要時間', 'Commute limit')}
                <div className="iv-input">
                  <input
                    type="number"
                    min={1}
                    max={360}
                    inputMode="numeric"
                    aria-label={l('到', '目的地', 'To ') + t.name}
                    value={rest.commute ?? ''}
                    placeholder="30"
                    onChange={(e) =>
                      update({ commute: e.target.value ? Number(e.target.value) : undefined })
                    }
                  />
                  <span>{l('分钟', '分', 'min')}</span>
                </div>
              </label>
              <label>
                {l('换乘次数', '乗換回数', 'Transfers')}
                <select
                  aria-label={t.name + ' ' + l('换乘次数', '乗換回数', 'Transfers')}
                  value={rest.changes ?? ''}
                  onChange={(e) =>
                    update({
                      changes: e.target.value === '' ? undefined : (Number(e.target.value) as 0 | 1 | 2),
                    })
                  }
                >
                  {([undefined, 0, 1, 2] as const).map((n) => (
                    <option key={n ?? 'any'} value={n ?? ''}>
                      {changeLabel(n, lang)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        )
      })}
      {canAdd &&
        (trips.length === 0 || adding ? (
          <div className="if-block">
            <label className="iv-query">
              <Search size={17} />
              <input
                type="search"
                maxLength={80}
                aria-label={l('搜索通勤目的地', '通勤先検索', 'Search destinations')}
                value={q}
                placeholder={l(
                  '搜索学校、车站、地标',
                  '学校・駅・ランドマーク',
                  'School, station or landmark',
                )}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.preventDefault()
                }}
                onChange={(e) => query(e.target.value)}
              />
              {(!!q || trips.length > 0) && (
                <button
                  type="button"
                  aria-label={l('取消', 'キャンセル', 'Cancel')}
                  onClick={() => {
                    query('')
                    edit(false)
                  }}
                >
                  <X size={16} />
                </button>
              )}
            </label>
            <div className="iv-choices">
              {available.slice(0, 10).map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => {
                    set(addStop(f, { id: p.id, lat: p.lat, lng: p.lng, name: p.name }, single))
                    query('')
                    edit(false)
                  }}
                >
                  {p.id.startsWith('pin-') ? <Flag size={14} /> : <MapPin size={14} />}
                  {p.name}
                </button>
              ))}
            </div>
            {!available.length && (
              <small>
                {l(
                  '没找到？可先在地图标记这个地点。',
                  '地図にピンを追加できます。',
                  'Try pinning it on the map.',
                )}
              </small>
            )}
          </div>
        ) : (
          <button type="button" className="if-add" onClick={() => edit(true)}>
            <Plus size={16} />
            {l('添加目的地', '目的地を追加', 'Add destination')}
          </button>
        ))}
      <small>
        {l(
          '含两端步行和候车，时间为估算。',
          '徒歩と待ち時間を含む目安です。',
          'Estimates include walking and waiting.',
        )}
      </small>
    </div>
  )
}

type FilterProps = {
  initial: Preferences
  catalog: Catalog
  apply: Choose
  close: () => void
  scope?: Property[]
}
export function Filters({ initial, catalog, apply, close, scope }: FilterProps) {
  const { lang } = useShell(),
    l = pick(lang)
  const single = scope !== undefined
  const [f, set] = useState(initial)
  const sections = useMemo(() => filterSections(catalog, lang), [catalog, lang])
  const [open, expand] = useState<SectionKey | undefined>(() =>
    single ? sections.find((s) => sectionSummary(s, initial, lang).length)?.id : 'cost',
  )
  const [tab, pickTab] = useState<TravelPanel>(() => travelTab(initial))
  const draft = useDeferredValue(f)
  const count = useMemo(() => exactHomes(scope ?? catalog.homes, draft).length, [scope, catalog, draft])
  const summary = filterSummary(sections, f, lang)
  const parsed = (single ? spotlightSchema : finderPreferences).safeParse(f)
  const error =
    fieldError(f, lang) ||
    (!parsed.success && (!single || preferenceCount(f))
      ? l(
          '请核对数值、日期和通勤时间',
          '数値・日付・所要時間をご確認ください',
          'Check values, dates and commute limits',
        )
      : '')
  const title = single
    ? l('自定义高亮', 'カスタム表示', 'Custom highlight')
    : l('筛选', '条件を選ぶ', 'Filters')
  const submit = single
    ? l('只看符合的房源', '該当物件だけ表示', 'Show matches')
    : l('查看房源', '物件を見る', 'Show homes')
  return (
    <Dialog title={title} close={close}>
      <form
        className="iv-picker if-sheet"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          if (!error && parsed.success) apply(parsed.data)
        }}
      >
        {single && (
          <div className="if-intro">
            <b>{summary[0] || l('选择一个条件', '条件を1つ選択', 'Pick one criterion')}</b>
            <small>
              {l(
                '地图和列表只显示符合的房源。切回费用即可恢复。',
                '地図と一覧を絞り込みます。料金表示で元に戻ります。',
                'Map and list show matches only. Return to prices to restore all results.',
              )}
            </small>
          </div>
        )}
        {f.text && (
          <button type="button" className="if-add" onClick={() => set({ ...f, text: undefined })}>
            {f.text}
            <X size={16} />
          </button>
        )}
        {single && !open && (
          <div className="iv-choices if-quick">
            {quickHighlights(sections, lang).map(({ rule, label }) => (
              <button
                type="button"
                key={label}
                aria-pressed={summary[0] === label}
                onClick={() => set(summary[0] === label ? {} : rule)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {sections.map((section) => {
          const { id, title, subtitle, fields, groups } = section,
            Icon = icons[id],
            expanded = open === id
          const selected = sectionSummary(section, f, lang)
          return (
            <section key={id} className="if-section">
              <button
                type="button"
                className="if-label"
                aria-expanded={expanded}
                aria-label={title}
                onClick={(e) => {
                  const section = e.currentTarget
                  expand(expanded ? undefined : id)
                  if (!expanded) requestAnimationFrame(() => section.scrollIntoView?.({ block: 'nearest' }))
                }}
              >
                <Icon size={20} strokeWidth={1.8} />
                <span>
                  <strong>{title}</strong>
                  {!expanded && (
                    <small data-selected={!!selected.length}>
                      {selected.length ? selected.join(' · ') : subtitle}
                    </small>
                  )}
                </span>
                {!!selected.length && <b>{selected.length}</b>}
                <ChevronDown size={18} />
              </button>
              {expanded && (
                <div className="if-body">
                  {id === 'travel' && (
                    <>
                      <div className="if-tabs">
                        {travelTabs(f, lang).map(({ key, name, count }) => (
                          <button
                            type="button"
                            key={key}
                            aria-pressed={tab === key}
                            onClick={() => pickTab(key)}
                          >
                            {name}
                            {count ? ' · ' + count : ''}
                          </button>
                        ))}
                      </div>
                      {tab === 'dest' && <Commutes {...{ f, set, single, catalog }} />}
                    </>
                  )}
                  {!!fields.length && (
                    <div className="iv-pair">
                      {fields.map(({ key, label, placeholder, max, unit }) => (
                        <label key={key}>
                          {label}
                          <div className="iv-input">
                            <input
                              aria-label={label}
                              type="number"
                              min="1"
                              step="1"
                              max={max}
                              value={f[key] ?? ''}
                              inputMode="numeric"
                              placeholder={placeholder}
                              onChange={(e) => set(chooseNumber(f, key, e.target.value, single))}
                            />
                            <span>{unit}</span>
                          </div>
                        </label>
                      ))}
                      {id === 'cost' && (
                        <label>
                          {l('希望入住日', '入居希望日', 'Move-in date')}
                          <input
                            type="date"
                            min={jstDate()}
                            value={f.date || ''}
                            onChange={(e) =>
                              set(chooseCriterion(f, { date: e.target.value || undefined }, single))
                            }
                          />
                        </label>
                      )}
                    </div>
                  )}
                  {id === 'cost' && (
                    <small>
                      {l(
                        '月支出含管理费。入住费待核实的房源单列。',
                        '管理費込み。初期費用不明は別に表示。',
                        'Monthly includes management. Unconfirmed costs are separate.',
                      )}
                    </small>
                  )}
                  {groups
                    .filter((g) => id !== 'travel' || inTravelTab(g, tab))
                    .map((g, i) => (
                      <Choices key={g.key + i} {...{ g, f, set, single }} />
                    ))}
                  {(id === 'nearby' || id === 'sun') && (
                    <small>
                      {l(
                        '只匹配有记录的房源，景观和距离以实地为准。',
                        '記載のある物件のみ。眺望と距離は現地でご確認ください。',
                        'Only documented matches. Verify views and distances in person.',
                      )}
                    </small>
                  )}
                </div>
              )}
            </section>
          )
        })}
        <div className="if-actions">
          {error && <small role="alert">{error}</small>}
          <div className="iv-submit">
            <button type="button" onClick={() => set({})}>
              {l('清空', 'クリア', 'Reset')}
            </button>
            <button
              type="submit"
              aria-label={submit}
              className="iv-primary"
              disabled={!!error || !parsed.success}
            >
              {submit}
              {(!single || !!summary.length) && (
                <span aria-live="polite">{draft !== f ? '…' : count.toLocaleString()}</span>
              )}
            </button>
          </div>
        </div>
      </form>
    </Dialog>
  )
}
