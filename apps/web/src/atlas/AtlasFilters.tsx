import { SiteLink } from '../sitePaths'
import { useRef, useState } from 'react'
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  List,
  Map as MapIcon,
  Search,
  SlidersHorizontal,
  TrainFront,
  X,
  Check,
} from 'lucide-react'
import {
  tags,
  layouts,
  languages,
  type Lang,
  localized,
  yen,
  type Station,
  type School,
} from '@iesora/shared'
import { Dialog, go, useShell } from '../state'
import { atlasCopy, shortYen } from './copy'
import { numberOf, type Change } from './query'

type Field = 'rentMax' | 'initialMax' | 'campusMax'
type Panel = 'search' | 'all' | Field
type Filters = {
  params: URLSearchParams
  school?: School
  station?: Station
  schools: School[]
  stations: Station[]
  change: Change
  list: boolean
}
const options: Record<Field, number[]> = {
  rentMax: [60000, 70000, 80000, 90000, 100000, 120000],
  initialMax: [200000, 250000, 270000, 300000, 350000, 400000],
  campusMax: [5, 10, 15, 20, 30, 45],
}
const empty = () => go('/rent?view=map')
function SearchArea({
  schools,
  stations,
  params,
  change,
  close,
  onlySchool,
}: Filters & { close: () => void; onlySchool: boolean }) {
  const { lang, t } = useShell()
  const c = atlasCopy(lang)
  const [query, set] = useState(params.get('q') || '')
  const clean = (s: string) => s.trim().normalize('NFKC').toLowerCase()
  const matches = (s: Station | School) =>
    [s.nameZh, s.nameJa, s.nameKana, localized(s, lang), ...s.aliases, 'nameEn' in s ? s.nameEn : ''].some(
      (v) => v && clean(v).includes(clean(query)),
    )
  const groups = [schools.filter(matches), stations.filter(matches)]
  function pick(s: Station | School) {
    const nearSchool = 'nameEn' in s || 'propertyCount' in s
    change({
      q: '',
      area: '',
      schoolId: nearSchool ? s.id : '',
      stationId: nearSchool ? '' : s.id,
      box: '',
      sort: 'recommended',
      campusMax: nearSchool ? params.get('campusMax') || '' : '',
    })
    close()
  }
  const search = () => {
    const exact = [...schools, ...(onlySchool ? [] : stations)].find((s) =>
      [localized(s, lang), s.nameZh, s.nameJa, s.nameKana].map(clean).includes(clean(query)),
    )
    if (exact) {
      pick(exact)
      return
    }
    if (onlySchool) {
      if (groups[0]?.[0]) pick(groups[0][0])
      return
    }
    change({ q: query, schoolId: '', stationId: '', area: '', box: '' })
    close()
  }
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
            placeholder={c.search}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <button className="at-cta">{t('search')}</button>
      </form>
      {groups.map((results, i) =>
        onlySchool && i === 1 ? null : (
          <div key={i}>
            <h3>{i ? t('station') : t('school')}</h3>
            {!results.length && <p>{t('none')}</p>}
            {results.map((s) => (
              <button className="at-place" key={s.id} onClick={() => pick(s)}>
                {i ? <TrainFront /> : <GraduationCap />}
                <b>{localized(s, lang)}</b>
                <span>{lang === 'ja' ? s.nameKana : s.nameJa}</span>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        ),
      )}
    </div>
  )
}
function OptionPane({ field, value, apply }: { field: Field; value?: number; apply: (v: string) => void }) {
  const { lang, t } = useShell()
  const c = atlasCopy(lang)
  const isTime = field === 'campusMax'
  return (
    <div className="at-custom">
      <div className="at-options">
        {options[field].map((v) => (
          <button type="button" key={v} aria-pressed={v === value} onClick={() => apply(String(v))}>
            {isTime ? v + c.min : yen(v)} {v === value && <Check size={15} />}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          apply(String(new FormData(e.currentTarget).get('max') || ''))
        }}
      >
        <label>
          {isTime ? c.campus : c.l('自定义上限（日元）', '上限額（円）', 'Custom limit (JPY)')}
          <input
            type="number"
            name="max"
            min={isTime ? 1 : 0}
            step={1}
            max={isTime ? 240 : 100000000}
            inputMode="numeric"
            defaultValue={value}
            placeholder={t('any')}
          />
        </label>
        <div className="at-dialog-foot">
          <button type="button" className="at-plain" onClick={() => apply('')}>
            {t('any')}
          </button>
          <button className="at-cta">{t('confirm')}</button>
        </div>
      </form>
      <p>
        {isTime
          ? c.l(
              '按房源与学校的距离估算，不代表实际步行路线。',
              '学校と物件の位置による目安です。',
              'Estimated from location, not a walking route.',
            )
          : c.feeNote}
      </p>
    </div>
  )
}
function More({ params, school, schools, stations, change, close }: Filters & { close: () => void }) {
  const { lang, t, changeLang } = useShell()
  const c = atlasCopy(lang)
  const [sid, setSid] = useState(school?.id || '')
  const [warning, warn] = useState('')
  const get = (k: string) => params.get(k) || ''
  const number = (name: string, label: string, step = 1, max = 100000000) => (
    <input
      key={name}
      name={name}
      type="number"
      min={name.endsWith('Max') && (name === 'walkMax' || name === 'campusMax') ? 1 : 0}
      step={step}
      max={max}
      defaultValue={get(name)}
      aria-label={label}
      placeholder={label}
    />
  )
  return (
    <form
      className="at-advanced"
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        const values: Record<string, string> = {}
        for (const key of [
          'tags',
          'layouts',
          'q',
          'schoolId',
          'stationId',
          'area',
          'rentMin',
          'rentMax',
          'initialMax',
          'campusMax',
          'sizeMin',
          'sizeMax',
          'walkMax',
        ])
          values[key] = data.getAll(key).join(',').trim()
        for (const field of ['rent', 'size']) {
          const min = values[field + 'Min'],
            max = values[field + 'Max']
          if (min && max && Number(min) > Number(max)) {
            warn(c.budgetError)
            return
          }
        }
        change(values)
        close()
      }}
    >
      <p>{c.feeNote}</p>
      <div className="at-fields">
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
        <label>
          {t('school')}
          <select name="schoolId" value={sid} onChange={(e) => setSid(e.target.value)}>
            <option value="">{t('any')}</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {localized(s, lang)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('station')}
          <select name="stationId" defaultValue={get('stationId')}>
            <option value="">{t('any')}</option>
            {stations.map((s) => (
              <option key={s.id} value={s.id}>
                {localized(s, lang)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {c.search}
          <input type="search" name="q" defaultValue={get('q')} maxLength={120} placeholder={t('any')} />
        </label>
        <label>
          {t('areaName')}
          <input name="area" defaultValue={get('area')} maxLength={100} placeholder={t('any')} />
        </label>
        <label>
          {c.monthly} · {c.mgmt} (¥)
          <span>
            {number('rentMin', t('min'))}–{number('rentMax', t('max'))}
          </span>
        </label>
        <label>
          {c.initial} (¥){number('initialMax', c.initial)}
        </label>
        <label>
          {c.campus} ({c.min.trim()})
          {sid ? number('campusMax', c.campus, 1, 240) : <input disabled placeholder={c.selectSchool} />}
        </label>
        <label>
          {t('walkMax')}
          {number('walkMax', t('walkMax'), 1, 60)}
        </label>
        <label>
          {t('area')} (m²)
          <span>
            {number('sizeMin', t('min'), 0.1, 300)}–{number('sizeMax', t('max'), 0.1, 300)}
          </span>
        </label>
      </div>
      {(['layouts', 'tags'] as const).map((k) => (
        <fieldset key={k}>
          <legend>{k === 'tags' ? t('perks') : t('layout')}</legend>
          <div>
            {(k === 'tags' ? tags : layouts).map((v) => (
              <label key={v}>
                <input type="checkbox" name={k} value={v} defaultChecked={get(k).split(',').includes(v)} />
                <span>{k === 'tags' ? t(v as (typeof tags)[number]) : v}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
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
        <button className="at-cta">
          <Search size={16} />
          {t('search')}
        </button>
      </div>
    </form>
  )
}
export function AtlasFilters(props: Filters) {
  const { school, station, params, change, list } = props
  const { lang, t } = useShell()
  const c = atlasCopy(lang)
  const [panel, open] = useState<Panel>()
  const pendingCampus = useRef(false)
  const title = {
    search: c.search,
    all: c.advanced,
    rentMax: c.monthly,
    initialMax: c.initial,
    campusMax: c.campus,
  }
  const location = school || station
  const extra =
    ['tags', 'layouts', 'walkMax', 'area', 'sizeMin', 'sizeMax', 'rentMin'].filter((k) => params.get(k))
      .length + Number(!!(station && school))
  const active = !!(location || params.get('q') || params.get('area'))
  const close = () => {
    open(undefined)
    pendingCampus.current = false
  }
  return (
    <div className="at-filterbar">
      <div className="at-selector">
        <SiteLink className="at-back" aria-label={t('home')} href="/">
          <ArrowLeft size={19} />
        </SiteLink>
        <button className="at-location" onClick={() => open('search')}>
          {school ? <GraduationCap size={21} /> : station ? <TrainFront size={18} /> : <Search size={18} />}
          <span>
            {school && station
              ? localized(school, lang) + ' · ' + localized(station, lang)
              : location
                ? localized(location, lang)
                : params.get('q') || params.get('area') || c.search}
          </span>
          {active && <Search className="at-find" size={17} />}
        </button>
        {active && (
          <button
            className="at-del-place"
            title={c.clear}
            aria-label={c.clear}
            onClick={() => change({ schoolId: '', stationId: '', q: '', area: '', box: '' })}
          >
            <X size={16} />
          </button>
        )}
      </div>
      <div className="at-limits">
        {(['rentMax', 'initialMax', 'campusMax'] as const).map((field) => {
          const v = numberOf(params.get(field))
          const time = field === 'campusMax'
          return (
            <button
              key={field}
              type="button"
              aria-label={title[field] + ' ' + (v == null ? t('any') : time ? v + c.min : yen(v))}
              className="at-limit"
              data-on={v !== undefined}
              onClick={() => {
                if (time && !school) {
                  pendingCampus.current = true
                  open('search')
                } else open(field)
              }}
            >
              <span className="at-wide">{title[field]}</span>
              <span className="at-short">
                {time ? c.to : field === 'initialMax' ? c.shortInitial : c.monthly}
                {v !== undefined && ' ≤'}
              </span>
              {v !== undefined ? (
                <b>
                  {time ? v + c.min : shortYen(v, lang)}
                  {!time && lang === 'zh' && <span className="at-wide">{c.cap}</span>}
                </b>
              ) : (
                <span className="at-wide">{t('any')}</span>
              )}
              <ChevronDown className="at-wide" size={15} />
            </button>
          )
        })}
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
                if (next) open('campusMax')
              }}
            />
          ) : panel === 'all' ? (
            <More {...props} close={close} />
          ) : (
            <OptionPane
              field={panel}
              value={numberOf(params.get(panel))}
              apply={(value) => {
                change({ [panel]: value })
                close()
              }}
            />
          )}
        </Dialog>
      )}
    </div>
  )
}
