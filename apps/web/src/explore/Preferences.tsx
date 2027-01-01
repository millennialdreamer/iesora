import { useState } from 'react'
import {
  ArrowRight,
  Building2,
  Check,
  Flag,
  GraduationCap,
  Search,
  TrainFront,
  Trash2,
  X,
} from 'lucide-react'
import {
  jstDate,
  pick,
  popularTags,
  searchPins,
  typedSearch,
  type Catalog,
  type DestinationPin,
  type Preferences,
} from '@iesora/shared'
import { Dialog, useShell } from '../state'
import { SiteLink } from '../sitePaths'
import { saveDevice, useDeviceStore } from '../device'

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
  const matches = searchPins(catalog, q, lang)
  const choose = (target: DestinationPin) =>
    apply({ ...initial, target, text: undefined, commute: initial.commute || 30 })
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
        {!!initial.target && (
          <button
            className="iv-clear"
            onClick={() => apply({ ...initial, target: undefined, commute: undefined, text: undefined })}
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
                    saveDevice({ pins: pins.filter((x) => x.id !== p.id) })
                    if (initial.target?.id === p.id)
                      apply({ ...initial, target: undefined, commute: undefined })
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </>
        )}
        <h3>{l('通学目的地', '通学先', 'Commute to')}</h3>
        {matches.map(({ school, ...p }) => (
          <button className="iv-match" key={p.id} onClick={() => choose(p)}>
            {school ? <GraduationCap /> : <TrainFront />}
            {p.name}
            <small>{l('30 分钟内', '30分以内', 'Within 30 min')}</small>
          </button>
        ))}
        {!!q.trim() && (
          <button
            className="iv-match"
            onClick={() => apply({ ...initial, target: undefined, commute: undefined, text: q.trim() })}
          >
            <Building2 />
            {l('搜索房源', '物件を検索', 'Search listings')} · {q}
          </button>
        )}
        <SiteLink className="iv-more" href="/schools">
          {l('查看所有学校', '全学校を見る', 'All schools')} <ArrowRight size={15} />
        </SiteLink>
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
export function Filters({
  initial,
  catalog,
  apply,
  close,
  places,
}: {
  initial: Preferences
  catalog: Catalog
  apply: Choose
  close: () => void
  places: Choose
}) {
  const { lang, t } = useShell(),
    l = pick(lang)
  const [f, set] = useState(initial)
  const field = (
    key: 'initial' | 'monthly' | 'commute' | 'size' | 'walk',
    label: string,
    placeholder: string,
    max: number,
    unit: string,
  ) => (
    <label>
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
          onChange={(e) => set({ ...f, [key]: Number(e.target.value) || undefined })}
        />
        <span>{unit}</span>
      </div>
    </label>
  )
  const money = l('日元', '円', 'JPY'),
    min = l('分钟', '分', 'min')
  const choices = Array.from(new Set(catalog.homes.map((h) => h.layout).filter(Boolean))).sort()
  return (
    <Dialog title={l('筛选', '条件を選ぶ', 'Filters')} close={close}>
      <form
        className="iv-picker"
        onSubmit={(e) => {
          e.preventDefault()
          apply(f)
        }}
      >
        <div className="iv-pair">
          {field('monthly', l('月支出上限', '月額上限', 'Monthly cap'), '80,000', 100000000, money)}
          {field('initial', l('入住总额上限', '初期費用上限', 'Move-in cap'), '350,000', 1000000000, money)}
        </div>
        <small>
          {l(
            '月支出含管理费。填写入住预算后，费用待核实的房源单独显示。',
            '管理費込み。初期費用が不明な場合は別に表示します。',
            'Includes management. Unconfirmed move-in costs are shown separately when capped.',
          )}
        </small>
        <div className="iv-pair">
          {field('walk', l('到站步行', '駅まで徒歩', 'Walk to station'), '10', 240, min)}
          {field('size', l('最小面积', '専有面積', 'Min. size'), '20', 9999, 'm²')}
          {f.target ? (
            field('commute', l('到', '通学先', 'To ') + f.target.name, '30', 360, min)
          ) : (
            <button
              type="button"
              className="iv-match"
              onClick={() => {
                places(f)
              }}
            >
              <GraduationCap />
              {l('选择通学地点', '通学先', 'Destination')}
            </button>
          )}
          <label>
            {l('希望入住日', '入居希望日', 'Move-in date')}
            <input
              type="date"
              min={jstDate()}
              value={f.date || ''}
              onChange={(e) => set({ ...f, date: e.target.value || undefined })}
            />
          </label>
        </div>
        <h3>{l('户型', '間取り', 'Layout')}</h3>
        <div className="iv-choices">
          {choices.map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={f.layout === a}
              onClick={() => set({ ...f, layout: f.layout === a ? undefined : a })}
            >
              {a}
            </button>
          ))}
        </div>
        <h3>{l('房源条件', 'こだわり', 'Features')}</h3>
        <div className="iv-choices">
          {popularTags.map((a) => {
            const on = !!f.tags?.includes(a)
            return (
              <button
                type="button"
                key={a}
                aria-pressed={on}
                onClick={() =>
                  set({ ...f, tags: on ? f.tags!.filter((v) => v !== a) : [...(f.tags ?? []), a] })
                }
              >
                {on && <Check size={14} />}
                {t(a)}
              </button>
            )
          })}
        </div>
        <SiteLink className="iv-more" href="/city">
          {l('多地通勤与城市地图', '複数の通勤先から探す', 'Multi-stop commute map')}{' '}
          <ArrowRight size={15} />
        </SiteLink>
        <div className="iv-submit">
          <button type="button" onClick={() => set({})}>
            {l('清空', 'クリア', 'Reset')}
          </button>
          <button className="iv-primary">{l('查看房源', '物件を見る', 'Show homes')}</button>
        </div>
      </form>
    </Dialog>
  )
}
