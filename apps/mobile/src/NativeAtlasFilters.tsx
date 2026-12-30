import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import {
  layouts,
  localized,
  tags,
  type AtlasBudget,
  type Filter,
  type School,
  type Station,
} from '@iesora/shared'
import { Button, Chip, Field, Ionicons, Sheet, ui, useApp } from './base'
import { atlasLabels, danger, green, muted } from './NativeAtlasTexts'

export type RentalSearch = {
  filter: Filter
  budget: AtlasBudget
  selected?: string
  mode?: 'monthly' | 'initial'
}
export type AtlasPanel = 'search' | 'filter' | 'sort' | 'rentMax' | 'initialMax' | 'campusMax'
type Catalog = { schools: School[]; stations: Station[] }
type Props = Catalog & {
  current: RentalSearch
  panel: AtlasPanel
  close: () => void
  apply: (search: RentalSearch) => void
  showLanguage: () => void
}

// A new anchor keeps the user's budgets but drops the previous map area and place.
export function schoolSearch(search: RentalSearch | undefined, schoolId: string): RentalSearch {
  return {
    filter: { ...search?.filter, schoolId, q: undefined, stationId: undefined, area: undefined },
    budget: { ...search?.budget, bounds: undefined },
  }
}

function normalize(s: string) {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s/g, '')
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96))
}
function names(place: School | Station) {
  return [
    place.nameZh,
    place.nameJa,
    place.nameKana,
    'nameEn' in place ? place.nameEn || '' : '',
    ...place.aliases,
  ].map(normalize)
}

function PlaceSearch({ current, schools, stations, apply, close }: Omit<Props, 'panel' | 'showLanguage'>) {
  const { t, lang } = useApp()
  const a = atlasLabels(lang)
  const [value, type] = useState(current.filter.q ?? '')
  const key = normalize(value)
  const matches = (s: School | Station) => names(s).some((n) => n.includes(key))
  const choose = (place: School | Station) => {
    if ('propertyCount' in place) apply(schoolSearch(current, place.id))
    else
      apply({
        filter: {
          ...current.filter,
          stationId: place.id,
          schoolId: undefined,
          q: undefined,
          area: undefined,
        },
        budget: { initialMax: current.budget.initialMax },
      })
  }
  const submit = () => {
    // A campus alias may also be a station's actual name.
    const places = [...schools, ...stations]
    const exact =
      key &&
      (places.find((s) =>
        [s.nameJa, s.nameZh, s.nameKana, 'nameEn' in s ? (s.nameEn ?? '') : '']
          .map(normalize)
          .includes(key),
      ) ??
        places.find((s) => names(s).includes(key)))
    if (exact) return choose(exact)
    apply({
      filter: {
        ...current.filter,
        q: value.trim(),
        schoolId: undefined,
        stationId: undefined,
        area: undefined,
      },
      budget: { initialMax: current.budget.initialMax },
    })
  }
  return (
    <Sheet title={t('search')} close={close}>
      <Field
        label={t('searchHint')}
        placeholder={t('searchHint')}
        autoFocus
        returnKeyType="search"
        maxLength={120}
        value={value}
        onChangeText={type}
        onSubmitEditing={submit}
      />
      <Button
        icon="search-outline"
        label={key ? a.keyword + ' · ' + value.trim() : t('allHomes')}
        action={submit}
      />
      {(
        [
          ['school', schools.filter(matches)],
          ['station', stations.filter(matches)],
        ] as const
      ).map(
        ([kind, places]) =>
          places.length > 0 && (
            <View key={kind} style={ui.tight}>
              <Text style={ui.h3}>{t(kind)}</Text>
              {places.map((place) => (
                <Pressable
                  key={place.id}
                  accessibilityRole="button"
                  onPress={() => choose(place)}
                  style={[ui.between, ui.line, { paddingBottom: 7 }]}
                >
                  <Ionicons
                    name={kind === 'school' ? 'school-outline' : 'train-outline'}
                    size={20}
                    color={green}
                  />
                  <View style={ui.flex}>
                    <Text style={ui.label}>{localized(place, lang)}</Text>
                    <Text style={ui.muted}>
                      {'city' in place
                        ? place.city + ' · ' + place.propertyCount + ' ' + t('found')
                        : place.lines.join(' · ')}
                    </Text>
                  </View>
                  {(current.filter.schoolId === place.id || current.filter.stationId === place.id) && (
                    <Ionicons name="checkmark-circle" size={19} color={green} />
                  )}
                </Pressable>
              ))}
            </View>
          ),
      )}
    </Sheet>
  )
}

const SORT_OPTIONS = [
  ['recommended', 'recommended'],
  ['rentAsc', 'cheapest'],
  ['walkAsc', 'closest'],
  ['newest', 'newest'],
] as const
function SortChoices({
  value = 'recommended',
  set,
}: {
  value?: Filter['sort']
  set: (s: Filter['sort']) => void
}) {
  const { t } = useApp()
  return (
    <View style={ui.row}>
      {SORT_OPTIONS.map(([k, label]) => (
        <Chip key={k} label={t(label)} selected={value === k} action={() => set(k)} />
      ))}
    </View>
  )
}
function toggle<T>(values: T[] = [], item: T) {
  return values.includes(item) ? values.filter((v) => v !== item) : [...values, item]
}
const NUMBERS = ['rentMax', 'initialMax', 'campusMax', 'rentMin', 'sizeMin', 'sizeMax', 'walkMax'] as const
type Numeric = (typeof NUMBERS)[number]
const SHORTCUTS = {
  rentMax: [60000, 70000, 80000, 90000, 100000, 120000],
  initialMax: [150000, 200000, 250000, 270000, 300000, 400000],
  campusMax: [10, 15, 20, 25, 30, 45],
}
function initialValues({ filter, budget }: RentalSearch) {
  const combined = { ...filter, ...budget }
  return Object.fromEntries(NUMBERS.map((key) => [key, String(combined[key] ?? '')])) as Record<
    Numeric,
    string
  >
}

export function NativeAtlasFilters(props: Props) {
  const { current, apply, close, schools, stations, panel, showLanguage } = props
  const { t, lang, user, login, navigate } = useApp()
  const a = atlasLabels(lang)
  const [draft, setDraft] = useState(current)
  const [values, write] = useState(() => initialValues(current))
  const { filter, budget } = draft
  const patch = (changes: Filter) => setDraft({ ...draft, filter: { ...filter, ...changes } })
  const clearArea = () => setDraft({ ...draft, budget: { ...budget, bounds: undefined } })
  if (panel === 'search') return <PlaceSearch {...props} />
  if (panel === 'sort')
    return (
      <Sheet title={t('sort')} close={close}>
        <SortChoices value={filter.sort} set={(sort) => apply({ ...draft, filter: { ...filter, sort } })} />
      </Sheet>
    )

  const labels = {
    rentMax: a.monthlyMax,
    initialMax: a.initialMax,
    campusMax: a.campusMax,
    rentMin: a.monthlyMin,
    sizeMin: t('area') + ' · ' + t('min') + ' (m²)',
    sizeMax: t('area') + ' · ' + t('max') + ' (m²)',
    walkMax: t('walkMax'),
  }
  const num = (k: Numeric) => (values[k] === '' ? undefined : Number(values[k]))
  const invalid =
    NUMBERS.some((k) => {
      const n = num(k)
      if (n === undefined) return false
      if (!Number.isFinite(n) || n < 0 || n > Number.MAX_SAFE_INTEGER) return true
      if (k === 'sizeMin' || k === 'sizeMax') return false
      if (!Number.isInteger(n)) return true
      if (k === 'campusMax') return n < 1
      return k === 'walkMax' && (n < 1 || n > 60)
    }) ||
    (num('sizeMin') ?? 0) > (num('sizeMax') ?? Infinity) ||
    (num('rentMin') ?? 0) > (num('rentMax') ?? Infinity)
  const submit = () => {
    if (invalid) return
    apply({
      filter: {
        ...filter,
        q: filter.q?.trim(),
        area: filter.area?.trim(),
        rentMax: num('rentMax'),
        rentMin: num('rentMin'),
        sizeMin: num('sizeMin'),
        sizeMax: num('sizeMax'),
        walkMax: num('walkMax'),
      },
      budget: {
        ...budget,
        initialMax: num('initialMax'),
        campusMax: filter.schoolId ? num('campusMax') : undefined,
      },
    })
  }
  const numberField = (k: Numeric) => {
    const decimal = k === 'sizeMin' || k === 'sizeMax'
    const presets = k === 'rentMax' || k === 'initialMax' || k === 'campusMax' ? SHORTCUTS[k] : undefined
    if (k === 'campusMax' && !filter.schoolId)
      return (
        <Text key={k} style={ui.muted}>
          {a.chooseSchool}
        </Text>
      )
    return (
      <View key={k} style={ui.tight}>
        <Field
          label={labels[k]}
          value={values[k]}
          keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
          placeholder={t('any')}
          maxLength={12}
          onChangeText={(text) => {
            const next = text.normalize('NFKC').replace(/[,\s]/g, '')
            if ((decimal ? /^\d*\.?\d*$/ : /^\d*$/).test(next)) write({ ...values, [k]: next })
          }}
          onSubmitEditing={submit}
        />
        {presets && panel !== 'filter' && (
          <View style={ui.row}>
            {presets.map((n) => (
              <Chip
                key={n}
                label={k === 'campusMax' ? n + ' ' + a.min : a.money(n)}
                selected={num(k) === n}
                action={() => write({ ...values, [k]: String(n) })}
              />
            ))}
            <Chip
              label={t('any')}
              selected={values[k] === ''}
              action={() => write({ ...values, [k]: '' })}
            />
          </View>
        )}
      </View>
    )
  }
  const action = (
    <>
      {invalid && <Text style={{ color: danger }}>{a.limitsError}</Text>}
      <Button label={t('search')} action={submit} disabled={invalid} />
    </>
  )
  if (panel !== 'filter')
    return (
      <Sheet
        title={panel === 'rentMax' ? a.monthly : panel === 'initialMax' ? a.initialSum : t('commute')}
        close={close}
      >
        {numberField(panel)}
        <Text style={ui.muted}>{panel === 'campusMax' ? a.estimate : t('feeTip')}</Text>
        {action}
      </Sheet>
    )
  return (
    <Sheet title={t('filter')} close={close}>
      <View style={ui.between}>
        <Button
          label={t('reset')}
          mode="link"
          action={() => {
            const empty = { filter: {}, budget: {} }
            setDraft(empty)
            write(initialValues(empty))
          }}
        />
        <Button label={t('search')} action={submit} disabled={invalid} />
      </View>
      {invalid && <Text style={{ color: danger }}>{a.limitsError}</Text>}
      {budget.bounds && (
        <Button label={a.areaReset} icon="close-circle-outline" action={clearArea} mode="soft" />
      )}
      <Text style={ui.h3}>{t('sort')}</Text>
      <SortChoices value={filter.sort} set={(sort) => patch({ sort })} />
      <Field
        label={t('searchHint')}
        value={filter.q || ''}
        maxLength={120}
        onChangeText={(q) => patch({ q })}
      />
      <Field
        label={t('areaName')}
        value={filter.area || ''}
        maxLength={100}
        onChangeText={(area) => patch({ area })}
      />
      <Text style={ui.h3}>{t('school')}</Text>
      <View style={ui.row}>
        {schools.map((s) => (
          <Chip
            label={localized(s, lang)}
            key={s.id}
            selected={filter.schoolId === s.id}
            action={() => {
              const schoolId = filter.schoolId === s.id ? undefined : s.id
              if (!schoolId) write({ ...values, campusMax: '' })
              setDraft({ filter: { ...filter, schoolId }, budget: { ...budget, bounds: undefined } })
            }}
          />
        ))}
      </View>
      {NUMBERS.map(numberField)}
      <Text style={ui.h3}>{t('station')}</Text>
      <View style={ui.row}>
        {stations.map((s) => (
          <Chip
            label={localized(s, lang)}
            key={s.id}
            selected={filter.stationId === s.id}
            action={() => patch({ stationId: filter.stationId === s.id ? undefined : s.id })}
          />
        ))}
      </View>
      <Text style={ui.h3}>{t('layout')}</Text>
      <View style={ui.row}>
        {layouts.map((k) => (
          <Chip
            label={k}
            key={k}
            selected={filter.layouts?.includes(k)}
            action={() => patch({ layouts: toggle(filter.layouts, k) })}
          />
        ))}
      </View>
      <Text style={ui.h3}>{t('perks')}</Text>
      <View style={ui.row}>
        {tags.map((k) => (
          <Chip
            label={t(k)}
            key={k}
            selected={filter.tags?.includes(k)}
            action={() => patch({ tags: toggle(filter.tags, k) })}
          />
        ))}
      </View>
      {action}
      <View style={[ui.between, ui.line]}>
        <Button
          icon="globe-outline"
          mode="link"
          label={t('lang')}
          action={() => {
            close()
            showLanguage()
          }}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            close()
            if (user) navigate({ tab: 'me' })
            else login()
          }}
        >
          <Text style={{ color: muted }}>{user?.nickname || t('signIn')}</Text>
        </Pressable>
      </View>
    </Sheet>
  )
}
