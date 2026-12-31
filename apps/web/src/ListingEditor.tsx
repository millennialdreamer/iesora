import { useState } from 'react'
import {
  enums,
  layouts,
  localized,
  tags,
  listingInput,
  type ListingInput,
  type Station,
  type School,
  pick,
  roomKeys,
  roomName,
  type RoomKey,
} from '@iesora/shared'
import { useShell, go, useAction, useData, Loading } from './state'
import { FileField, PrivateFile, textOf } from './Controls'
import { FeeFields, readCosts } from './FeeFields'
type Draft = Partial<ListingInput>
type Extraction = {
  draft: Draft
  missingFields: string[]
  duplicates?: { id: string; title: string }[]
  remainingToday?: number
  source?: string
}
type CsvRow = { line: number; ok: boolean; propertyId?: string; errors: string[]; warnings: string[] }
export function ListingEditor({ id, importing = false }: { id?: string; importing?: boolean }) {
  const { t, api } = useShell(),
    { run, pending } = useAction()
  const [text, change] = useState(''),
    [seed, setSeed] = useState<Extraction>(),
    [serial, setSerial] = useState(0)
  const [csv, setCsv] = useState<CsvRow[]>([])
  const duplicate = new URLSearchParams(location.search).get('copy')
  const info = useData('listing/' + id + duplicate, async (a) => {
    const [schools, stations, detail, copy] = await Promise.all([
      a.all<School>('/schools'),
      a.all<Station>('/stations'),
      id ? a.detail(id) : null,
      duplicate ? a.post<Extraction>('/properties/' + duplicate + '/duplicate') : null,
    ])
    const draft = (
      detail
        ? { ...detail.property, schoolId: detail.property.firstSchoolId, costItems: detail.costs.items }
        : (copy?.draft ?? {})
    ) as Draft
    return { schools, stations, draft }
  })
  async function extract(data: unknown) {
    setSeed(await api.post<Extraction>('/partner/properties/extract', data))
    setSerial((n) => n + 1)
  }
  return (
    <div className="flow">
      <a className="link fit" href="/partner/properties">
        ← {t('inventory')}
      </a>
      <h2>{t(id ? 'editHome' : importing ? 'importHome' : 'addHome')}</h2>
      {!id && (
        <div className="box flow">
          <label>
            {t('content')}
            <textarea
              value={text}
              onChange={(e) => change(e.target.value)}
              placeholder="物件名: 青禾 月租 7.2万 管理费 3000 1K 高田马场 步行5分 23㎡"
            />
          </label>
          <div className="actions">
            <button
              type="button"
              className="btn"
              onClick={() => run(() => extract({ type: 'text', text }))}
              disabled={pending || !text.trim()}
            >
              {t('extract')}
            </button>
            <FileField
              label={t('floorplan')}
              purpose="property"
              onReady={(fileKey) => extract({ type: 'image', fileKeys: [fileKey] })}
            />
            <FileField
              label="CSV · 1–200"
              purpose="property"
              accept=".csv,text/csv"
              onReady={async (fileKey) => {
                setCsv((await api.post<{ rows: CsvRow[] }>('/partner/properties/import', { fileKey })).rows)
              }}
            />
          </div>
          {seed && (
            <div className="note">
              <p>
                {seed.source} · {seed.remainingToday} / 100
              </p>
              <p>
                {t('required')} · {seed.missingFields.join(', ') || '—'}
              </p>
              {seed.duplicates?.map((d) => (
                <p key={d.id}>
                  {t('duplicate')} · {d.title}
                </p>
              ))}
            </div>
          )}
          {csv.map((row) => (
            <p key={row.line}>
              {row.line} ·{' '}
              {row.ok ? (
                <a className="link" href={'/partner/properties/' + row.propertyId + '/edit'}>
                  {t('editHome')}
                </a>
              ) : (
                row.errors.join(' / ')
              )}{' '}
              {row.warnings.join(' / ')}
            </p>
          ))}
        </div>
      )}
      {!info.data ? (
        <Loading {...info} />
      ) : (
        <ListingForm
          key={serial}
          id={id}
          draft={seed?.draft ?? info.data.draft}
          stations={info.data.stations}
          schools={info.data.schools}
        />
      )}
    </div>
  )
}

function ListingForm({
  draft: d,
  id,
  schools,
  stations,
}: {
  draft: Draft
  id?: string
  schools: School[]
  stations: Station[]
}) {
  const { api, t, toast, lang } = useShell(),
    { run, pending } = useAction()
  const [photos, set] = useState(d.photos ?? [])
  const patchPhoto = (i: number, patch: Partial<(typeof photos)[number]>) =>
    set((all) => all.map((x, n) => (n === i ? { ...x, ...patch } : x)))
  const [stops, select] = useState(
    d.stations?.length ? d.stations : [{ stationId: '', line: '', walkMin: 5 }],
  )
  const fields = [
    ['title', t('listTitle')],
    ['buildingName', 'Building · ' + t('optional')],
    ['prefecture', '都道府県'],
    ['city', '市区町村'],
    ['addressPublic', t('address') + ' · 町丁目'],
    ['addressFull', t('address') + ' · ' + t('agent') + ' / ' + t('admin')],
    ['lat', t('lat')],
    ['lng', t('lng')],
    ['sizeSqm', t('area') + ' m²'],
    ['floor', t('floor')],
    ['totalFloors', '总楼层 / 階数 / Floors'],
    ['orientation', t('orientation')],
    ['builtYear', t('builtYear')],
    ['rent', t('rent') + ' ¥'],
    ['mgmtFee', t('mgmtFee') + ' ¥'],
    ['availableFrom', '入住日期 / 入居可能日 / Available'],
  ] as const
  const numeric = ['lat', 'lng', 'sizeSqm', 'floor', 'totalFloors', 'builtYear', 'rent', 'mgmtFee']
  const optional = ['buildingName', 'orientation', 'builtYear', 'availableFrom']
  return (
    <form
      className="box flow"
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        void run(async () => {
          const obj = Object.fromEntries(
            fields.map(([key]) => [
              key,
              !textOf(f, key) ? null : numeric.includes(key) ? Number(f.get(key)) : textOf(f, key),
            ]),
          )
          const values = {
            ...obj,
            description: textOf(f, 'description'),
            schoolId: textOf(f, 'schoolId') || null,
            sourceLocale: textOf(f, 'sourceLocale'),
            layout: textOf(f, 'layout'),
            structure: textOf(f, 'structure') || null,
            tags: f.getAll('tag'),
            stations: stops.map(({ stationId, line, walkMin }, sort) => ({
              stationId,
              line,
              walkMin,
              sort,
            })),
            photos: photos.map(({ fileKey, kind, room, stagedKey }, sort) => ({
              fileKey,
              kind,
              sort,
              room: room as RoomKey | null | undefined,
              stagedKey,
            })),
            costItems: readCosts(f),
          }
          const checked = listingInput.safeParse(values)
          if (!checked.success) {
            const issue = checked.error.issues[0]!
            toast(issue.path.join('.') + ' · ' + issue.message)
            return
          }
          if (id) await api.patch('/properties/' + id, checked.data)
          else await api.post('/properties', checked.data)
          go('/partner/properties')
          toast(t('saved'))
        })
      }}
    >
      <div className="editorgrid">
        {fields.map(([k, label]) => (
          <label key={k}>
            {label}
            <input
              name={k}
              required={!optional.includes(k)}
              step="any"
              type={numeric.includes(k) ? 'number' : k === 'availableFrom' ? 'date' : 'text'}
              defaultValue={k === 'availableFrom' ? d[k]?.slice(0, 10) : (d[k] ?? '')}
            />
          </label>
        ))}
        <label>
          {t('layout')}
          <select name="layout" defaultValue={d.layout ?? '1K'}>
            {layouts.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          {t('structure')}
          <select name="structure" defaultValue={d.structure ?? ''}>
            <option value="">{t('optional')}</option>
            {enums.BuildingStructure.map((v) => (
              <option value={v} key={v}>
                {t(v)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('school')}
          <select name="schoolId" defaultValue={d.schoolId ?? ''}>
            <option value="">{t('optional')}</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {localized(s, lang)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('lang')}
          <select name="sourceLocale" defaultValue={d.sourceLocale ?? lang}>
            {['zh', 'ja', 'en'].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
      </div>
      <fieldset>
        <legend>{t('station')}</legend>
        {stops.map((s, i) => {
          const update = (patch: Partial<typeof s>) =>
            select((rows) => rows.map((v, k) => (i === k ? { ...v, ...patch } : v)))
          return (
            <div className="editorgrid" key={i}>
              <label>
                {t('station')}
                <select
                  required
                  value={s.stationId}
                  onChange={(e) =>
                    update({
                      stationId: e.target.value,
                      line: stations.find((v) => v.id === e.target.value)?.lines[0] ?? '',
                    })
                  }
                >
                  <option value="">{t('choose')}</option>
                  {stations.map((v) => (
                    <option key={v.id} value={v.id}>
                      {localized(v, lang)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                路线 / 路線 / Line
                <input required value={s.line} onChange={(e) => update({ line: e.target.value })} />
              </label>
              <label>
                {t('walk')}
                <input
                  required
                  value={s.walkMin ?? ''}
                  min={1}
                  max={60}
                  type="number"
                  onChange={(e) => update({ walkMin: Number(e.target.value) })}
                />
              </label>
              {i > 0 && (
                <button
                  type="button"
                  className="link"
                  onClick={() => select(stops.filter((_, k) => i !== k))}
                >
                  −
                </button>
              )}
            </div>
          )
        })}
        <button
          type="button"
          className="link"
          onClick={() => select([...stops, { stationId: '', line: '', walkMin: 5 }])}
        >
          ＋ {t('station')}
        </button>
      </fieldset>
      <fieldset>
        <legend>{t('perks')} · 1–8</legend>
        <div className="chips">
          {tags.map((k) => (
            <label className="check" key={k}>
              <input
                type="checkbox"
                name="tag"
                value={k}
                defaultChecked={d.tags ? d.tags.includes(k) : k === 'foreignerOk'}
              />
              {t(k)}
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        {t('description')}
        <textarea required defaultValue={d.description} name="description" />
      </label>
      <div className="actions">
        {(['photo', 'floorplan'] as const).map((kind) => (
          <FileField
            key={kind}
            purpose="property"
            label={t(kind === 'photo' ? 'photos' : 'floorplan')}
            onReady={(fileKey) => set((arr) => [...arr, { fileKey, kind }])}
          />
        ))}
      </div>
      <div className="chips photo-edit">
        {photos.map((p, i) => (
          <div key={p.fileKey}>
            <PrivateFile fileKey={p.fileKey} image />
            <button type="button" className="link" onClick={() => set(photos.filter((_, n) => n !== i))}>
              × {t(p.kind === 'photo' ? 'photos' : 'floorplan')}
            </button>
            {p.kind === 'photo' && (
              <>
                <select
                  aria-label={pick(lang)('这张拍的是哪里', '写真の部屋', 'Which room is this')}
                  value={p.room ?? ''}
                  onChange={(e) => patchPhoto(i, { room: (e.target.value || null) as RoomKey | null })}
                >
                  <option value="">{pick(lang)('哪个房间', '部屋を選ぶ', 'Which room')}</option>
                  {roomKeys.map((k) => (
                    <option key={k} value={k}>
                      {roomName(k, lang)}
                    </option>
                  ))}
                </select>
                {p.stagedKey ? (
                  <button type="button" className="link" onClick={() => patchPhoto(i, { stagedKey: null })}>
                    × {pick(lang)('摆家具的 AI 图', '家具配置のAI画像', 'AI furnished image')}
                  </button>
                ) : (
                  <FileField
                    purpose="property"
                    label={pick(lang)(
                      '加摆家具的 AI 图',
                      '家具配置のAI画像を追加',
                      'Add AI furnished image',
                    )}
                    onReady={(stagedKey) => patchPhoto(i, { stagedKey })}
                  />
                )}
              </>
            )}
          </div>
        ))}
      </div>
      <FeeFields items={d.costItems} />
      <button className="btn" type="submit" disabled={pending}>
        {t(id ? 'save' : 'saveDraft')}
      </button>
    </form>
  )
}
