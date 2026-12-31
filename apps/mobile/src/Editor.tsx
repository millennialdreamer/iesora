import { useState } from 'react'
import { Text, View } from './native'
import {
  enums,
  layouts,
  listingInput,
  localized,
  tags,
  type ListingInput,
  type Station,
  type School,
  type Tag,
  type CostInput,
  pick as choose,
  roomKeys,
  roomName,
  type RoomKey,
} from '@iesora/shared'
import { useApp, useLoad, useWork, Field, Chip, Button, ui, Wait } from './base'
import { Select, SelectFile, Attachment } from './Common'
type Draft = Partial<ListingInput>
type Extraction = {
  draft: Draft
  missingFields: string[]
  duplicates?: { title: string }[]
  remainingToday?: number
  source?: string
}
export function Editor({ id, copy }: { id?: string; copy?: boolean }) {
  const { t, api } = useApp()
  const { busy, run } = useWork()
  const [text, set] = useState(''),
    [seed, fill] = useState<Extraction>(),
    [n, tick] = useState(0),
    [rows, preview] = useState<string[]>([])
  const res = useLoad('editor' + id + copy, async (a) => {
    const [stations, schools, p, dup] = await Promise.all([
      a.all<Station>('/stations'),
      a.all<School>('/schools'),
      id && !copy ? a.detail(id) : null,
      id && copy ? a.post<Extraction>('/properties/' + id + '/duplicate') : null,
    ])
    const draft = (
      p
        ? { ...p.property, schoolId: p.property.firstSchoolId, costItems: p.costs.items }
        : (dup?.draft ?? {})
    ) as Draft
    return { draft, stations, schools }
  })
  async function extract(data: unknown) {
    fill(await api.post<Extraction>('/partner/properties/extract', data))
    tick((i) => i + 1)
  }
  return (
    <>
      {!id && (
        <View style={ui.box}>
          <Field label={t('content')} multiline value={text} onChangeText={set} />
          <Button
            label={t('extract')}
            disabled={busy || !text}
            action={() => run(() => extract({ type: 'text', text }))}
          />
          <SelectFile
            images
            label={t('floorplan')}
            purpose="property"
            onReady={(fileKey) => extract({ type: 'image', fileKeys: [fileKey] })}
          />
          <SelectFile
            csv
            label="CSV · 1–200"
            purpose="property"
            onReady={async (fileKey) => {
              const { rows } = await api.post<{
                rows: { ok: boolean; line: number; errors: string[]; warnings: string[] }[]
              }>('/partner/properties/import', { fileKey })
              preview(
                rows.map(
                  (x) => x.line + ' · ' + (x.ok ? '✓' : '×') + ' ' + [...x.errors, ...x.warnings].join(' '),
                ),
              )
            }}
          />
          {seed && (
            <Text style={ui.note}>
              {seed.source} · {seed.remainingToday} / 100 · {seed.missingFields.join(', ')}
            </Text>
          )}
          {rows.map((r) => (
            <Text key={r} style={ui.muted}>
              {r}
            </Text>
          ))}
        </View>
      )}
      {res.data ? (
        <EditorFields
          key={n}
          id={copy ? undefined : id}
          {...res.data}
          draft={seed?.draft ?? res.data.draft}
        />
      ) : (
        <Wait {...res} />
      )}
    </>
  )
}

function EditorFields({
  draft: d,
  id,
  stations,
  schools,
}: {
  draft: Draft
  id?: string
  stations: Station[]
  schools: School[]
}) {
  const { t, api, navigate, toast, lang } = useApp(),
    { run, busy } = useWork()
  const [data, set] = useState<Record<string, string>>(() =>
      Object.fromEntries(Object.entries(d).map(([k, v]) => [k, String(v ?? '')])),
    ),
    [selected, pick] = useState<Tag[]>(d.tags ?? ['studentOk', 'foreignerOk'])
  const [photos, add] = useState(d.photos ?? [])
  const [stops, change] = useState(
    d.stations?.length ? d.stations : [{ stationId: '', line: '', walkMin: 5 }],
  )
  const [costs, fee] = useState<CostInput[]>(
    d.costItems?.map(({ code, label, amount, months, confirmed, refundable }) => ({
      code,
      label,
      amount,
      months,
      confirmed,
      refundable,
    })) ??
      enums.CostCode.filter((k) => !['other', 'firstRent', 'mgmtFee'].includes(k)).map((code) => ({
        code,
      })),
  )
  const values = {
    title: t('listTitle'),
    buildingName: 'Building',
    prefecture: '都道府県',
    city: '市区町村',
    addressPublic: t('address') + ' · 町丁目',
    addressFull: t('address') + ' · ' + t('agent'),
    orientation: t('orientation'),
    availableFrom: 'YYYY-MM-DD',
    description: t('description'),
  }
  const numbers = {
    rent: t('rent'),
    mgmtFee: t('mgmtFee'),
    lat: t('lat'),
    lng: t('lng'),
    sizeSqm: t('area'),
    floor: t('floor'),
    totalFloors: '总楼层 / Floors',
    builtYear: t('builtYear'),
  }
  const write = (k: string, v: string) => set((prev) => ({ ...prev, [k]: v }))
  async function save() {
    const payload = {
      ...Object.fromEntries(
        Object.keys(values).map((k) => [
          k,
          k === 'availableFrom' ? data[k]?.slice(0, 10) || null : data[k] || null,
        ]),
      ),
      ...Object.fromEntries(Object.keys(numbers).map((k) => [k, data[k] ? Number(data[k]) : null])),
      layout: data.layout || '1K',
      structure: data.structure || null,
      schoolId: data.schoolId || null,
      sourceLocale: data.sourceLocale || lang,
      tags: selected,
      stations: stops.map(({ stationId, line, walkMin }, sort) => ({ stationId, line, walkMin, sort })),
      photos: photos.map(({ kind, fileKey, room, stagedKey }, sort) => ({
        kind,
        fileKey,
        sort,
        room: room as RoomKey | null | undefined,
        stagedKey,
      })),
      costItems: costs,
    }
    const checked = listingInput.safeParse(payload)
    if (!checked.success) return toast(checked.error.issues[0]!.path.join('.') + ' · ' + t('invalid'))
    if (id) await api.patch('/properties/' + id, checked.data)
    else await api.post('/properties', checked.data)
    navigate({ tab: 'manage', sub: 'inventory' })
    toast(t('saved'))
  }
  return (
    <View style={ui.stack}>
      {Object.entries(values).map(([k, label]) => (
        <Field
          label={label}
          key={k}
          multiline={k === 'description'}
          value={data[k] ?? ''}
          onChangeText={(v) => write(k, v)}
        />
      ))}
      {Object.entries(numbers).map(([k, label]) => (
        <Field
          label={label}
          key={k}
          keyboardType="numeric"
          value={data[k] ?? ''}
          onChangeText={(v) => write(k, v)}
        />
      ))}
      <Select
        label={t('layout')}
        options={layouts}
        selected={data.layout || '1K'}
        change={(v) => write('layout', v)}
      />
      <Select
        label={t('structure')}
        options={enums.BuildingStructure}
        selected={data.structure}
        change={(v) => write('structure', v)}
      />
      <Text style={ui.h3}>{t('school')}</Text>
      <View style={ui.row}>
        {schools.map((s) => (
          <Chip
            key={s.id}
            selected={data.schoolId === s.id}
            label={localized(s, lang)}
            action={() => write('schoolId', data.schoolId === s.id ? '' : s.id)}
          />
        ))}
      </View>
      {stops.map((stop, i) => {
        const setStop = (patch: Partial<typeof stop>) =>
          change((old) => old.map((v, n) => (n === i ? { ...v, ...patch } : v)))
        return (
          <View style={ui.box} key={i}>
            <Text style={ui.h3}>
              {t('station')} {i + 1}
            </Text>
            <View style={ui.row}>
              {stations.map((s) => (
                <Chip
                  key={s.id}
                  label={localized(s, lang)}
                  selected={stop.stationId === s.id}
                  action={() => setStop({ stationId: s.id, line: s.lines[0] })}
                />
              ))}
            </View>
            <Field label="路线 / Line" value={stop.line} onChangeText={(line) => setStop({ line })} />
            <Field
              label={t('walk')}
              value={String(stop.walkMin ?? '')}
              keyboardType="numeric"
              onChangeText={(v) => setStop({ walkMin: Number(v) })}
            />
            {i > 0 && (
              <Button label="−" mode="link" action={() => change(stops.filter((_, n) => n !== i))} />
            )}
          </View>
        )
      })}
      <Button
        mode="link"
        label={'＋ ' + t('station')}
        action={() => change([...stops, { stationId: '', line: '', walkMin: 5 }])}
      />
      <View style={ui.row}>
        {tags.map((k) => (
          <Chip
            key={k}
            selected={selected.includes(k)}
            label={t(k)}
            action={() => pick(selected.includes(k) ? selected.filter((x) => x !== k) : [...selected, k])}
          />
        ))}
      </View>
      <SelectFile
        images
        purpose="property"
        label={t('photos')}
        onReady={(fileKey) => add([...photos, { kind: 'photo', fileKey }])}
      />
      {photos.map((p) => (
        <View key={p.fileKey}>
          <Attachment fileKey={p.fileKey} image />
          <Button label="×" mode="link" action={() => add(photos.filter((k) => k !== p))} />
          {p.kind === 'photo' && (
            <>
              <View style={ui.row}>
                {roomKeys.map((k) => (
                  <Chip
                    key={k}
                    label={roomName(k, lang)}
                    selected={p.room === k}
                    action={() =>
                      add(photos.map((x) => (x === p ? { ...x, room: x.room === k ? null : k } : x)))
                    }
                  />
                ))}
              </View>
              {p.stagedKey ? (
                <Button
                  mode="link"
                  label={'× ' + choose(lang)('摆家具的 AI 图', '家具配置のAI画像', 'AI furnished image')}
                  action={() => add(photos.map((x) => (x === p ? { ...x, stagedKey: null } : x)))}
                />
              ) : (
                <SelectFile
                  images
                  purpose="property"
                  label={choose(lang)(
                    '加摆家具的 AI 图',
                    '家具配置のAI画像を追加',
                    'Add AI furnished image',
                  )}
                  onReady={(stagedKey) => add(photos.map((x) => (x === p ? { ...x, stagedKey } : x)))}
                />
              )}
            </>
          )}
        </View>
      ))}
      <Text style={ui.h3}>{t('fees')}</Text>
      {costs.map((c, i) => (
        <Field
          key={i}
          label={c.label || t(c.code)}
          value={String(c.amount ?? '')}
          placeholder={t('askAgent')}
          keyboardType="numeric"
          onChangeText={(v) =>
            fee((prev) =>
              prev.map((x, n) =>
                n === i ? { ...x, amount: v ? Number(v) : null, months: null, confirmed: !!v } : x,
              ),
            )
          }
        />
      ))}
      <Button disabled={busy} label={t(id ? 'save' : 'saveDraft')} action={() => run(save)} />
    </View>
  )
}
