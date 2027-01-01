import { useState } from 'react'
import { View, Text, Pressable, TextInput } from './native'
import { Button, Chip, Field, Ionicons, Sheet, ui, useApp } from './base'
import { DateEntry } from './Common'
import { saveDevice, useDevice } from './device'
import {
  pick,
  searchPins,
  typedSearch,
  finderPreferences,
  popularTags,
  jstDate,
  type Preferences,
  type Catalog,
  type DestinationPin,
} from '@iesora/shared'

export function DiscoveryFilters({
  catalog,
  initial,
  close,
  search = false,
  done,
}: {
  catalog: Catalog
  initial: Preferences
  close: () => void
  search?: boolean
  done: (next: Preferences) => void
}) {
  const { lang, t } = useApp(),
    l = pick(lang)
  const { pins = [] } = useDevice()
  const [f, set] = useState<Preferences>(initial)
  const [q, write] = useState(f.text ?? '')
  const [error, warn] = useState('')
  const setTarget = (target: DestinationPin) => {
    write('')
    set({ ...f, target, text: undefined, commute: f.commute ?? 30 })
  }
  const apply = () => {
    const parsed = finderPreferences.safeParse(
      q.trim() ? typedSearch(catalog, q, lang, f) : { ...f, text: undefined },
    )
    if (!parsed.success || (parsed.data.date && parsed.data.date < jstDate())) {
      warn(l('请核对金额及入住日期', '金額と入居日をご確認ください', 'Check amounts and move-in date'))
      return
    }
    close()
    done(parsed.data)
  }
  function amount(
    key: 'monthly' | 'initial' | 'size' | 'walk' | 'commute',
    label: string,
    example: string,
  ) {
    return (
      <View style={{ flex: 1 }}>
        <Field
          label={label}
          placeholder={example}
          keyboardType="number-pad"
          maxLength={9}
          value={f[key]?.toString() || ''}
          onChangeText={(text) => set({ ...f, [key]: Number(text.replace(/\D/g, '')) || undefined })}
        />
      </View>
    )
  }
  const matches = searchPins(catalog, q, lang)
  return (
    <Sheet
      title={
        search
          ? l('想住在哪儿？', 'どこに住む？', 'Where to live?')
          : l('找房偏好', '検索条件', 'Home preferences')
      }
      close={close}
      foot={
        <>
          <Button
            label={l('重置', 'リセット', 'Reset')}
            mode="link"
            action={() => {
              set({})
              write('')
              warn('')
            }}
          />
          <Button label={l('应用条件', '適用する', 'Apply filters')} action={apply} wide />
        </>
      }
    >
      <View style={ui.tight}>
        <TextInput
          value={q}
          onChangeText={(v) => {
            write(v)
            if (v.trim()) set({ ...f, target: undefined, commute: undefined })
          }}
          style={ui.field}
          autoFocus={search}
          maxLength={120}
          returnKeyType="search"
          onSubmitEditing={apply}
          accessibilityLabel={t('search')}
          placeholder={l('搜索学校、车站、区域', '学校・駅・エリア', 'School, station or area')}
        />
        {!!f.target && (
          <Pressable
            style={ui.between}
            onPress={() => set({ ...f, target: undefined, commute: undefined })}
          >
            <Text style={[ui.label, ui.flex, { color: '--link' }]}>
              {l('通勤到 ', '目的地 ', 'Commute to ')}
              {f.target.name}
            </Text>
            <Ionicons name="close-circle" size={23} color="--muted" />
          </Pressable>
        )}
        {(q || !f.target) && (
          <View style={ui.row}>
            {matches.map((p) => (
              <Chip
                key={p.id}
                label={p.name}
                selected={false}
                action={() => setTarget({ name: p.name, id: p.id, lat: p.lat, lng: p.lng })}
              />
            ))}
          </View>
        )}
        {pins.map((p) => (
          <View key={p.id} style={ui.between}>
            <Button icon="pin-outline" mode="link" label={p.name} action={() => setTarget(p)} />
            <Pressable
              accessibilityLabel={l('移除标记', 'ピンを削除', 'Remove pin')}
              onPress={() => {
                saveDevice({ pins: pins.filter((i) => i.id !== p.id) })
                if (f.target?.id === p.id) set({ ...f, target: undefined, commute: undefined })
              }}
              hitSlop={10}
            >
              <Ionicons name="trash-outline" size={18} color="--muted" />
            </Pressable>
          </View>
        ))}
      </View>
      <View style={ui.between}>
        {amount('monthly', l('每月上限 · 日元', '月額上限 · 円', 'Monthly max · ¥'), '80000')}
        {amount('initial', l('入住上限 · 日元', '初期費用 · 円', 'Move-in max · ¥'), '270000')}
      </View>
      <View style={ui.between}>
        {amount('size', l('最小面积 · ㎡', '面積下限 · ㎡', 'Min · m²'), '20')}
        {amount('walk', l('到站步行 · 分', '徒歩 · 分', 'Walk · min'), '10')}
        {!!f.target && amount('commute', l('通勤 · 分', '通学 · 分', 'Trip · min'), '30')}
      </View>
      <DateEntry
        optional
        label={l('希望入住日期', '入居希望日', 'Move-in date')}
        value={f.date ?? ''}
        onChange={(v) => set({ ...f, date: v || undefined })}
      />
      <Text style={ui.label}>{t('layout')}</Text>
      <View style={ui.row}>
        {Array.from(new Set(catalog.homes.map((h) => h.layout)))
          .sort()
          .map((v) => (
            <Chip
              key={v}
              label={v}
              selected={f.layout === v}
              action={() => set({ ...f, layout: f.layout === v ? undefined : v })}
            />
          ))}
      </View>
      <Text style={ui.label}>{l('必须满足', '必須条件', 'Must-haves')}</Text>
      <View style={ui.row}>
        {popularTags.map((tag) => {
          const on = f.tags?.includes(tag)
          return (
            <Chip
              key={tag}
              label={t(tag)}
              selected={on}
              action={() =>
                set({ ...f, tags: on ? f.tags?.filter((v) => v !== tag) : [...(f.tags ?? []), tag] })
              }
            />
          )
        })}
      </View>
      {!!error && (
        <Text accessibilityRole="alert" style={ui.note}>
          {error}
        </Text>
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
