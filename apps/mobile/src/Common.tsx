import { useState, type ReactNode } from 'react'
import { Image, Linking } from 'react-native'
import { Text, View, Pressable, Ionicons } from './native'
import * as Picker from 'expo-document-picker'
import {
  pick,
  channels,
  featureText,
  jstDate,
  isCalendarDate,
  slotTimes,
  makeSlot,
  tokyoTime,
  type Contact,
  type Purpose,
  type Channel,
  type Slot,
} from '@iesora/shared'
import { Calendar, EmptyArt } from './looks/parts'
import { useApp, useLoad, useWork, ui, Field, Button, Chip, Sheet, Wait } from './base'
export function Submit({
  label,
  work,
  disabled = false,
  soft = false,
}: {
  label: string
  work: () => Promise<unknown>
  disabled?: boolean
  soft?: boolean
}) {
  const { refresh } = useApp(),
    { busy, run } = useWork()
  return (
    <Button
      label={label}
      disabled={busy || disabled}
      mode={soft ? 'soft' : 'solid'}
      action={() =>
        run(async () => {
          await work()
          refresh()
        })
      }
    />
  )
}
export function Command({
  label,
  path,
  body = {},
  input,
  children,
  work,
  confirm,
}: {
  label: string
  confirm?: string
  path?: string
  body?: object
  input?: string
  children?: ReactNode
  work?: (value: string) => Promise<unknown>
}) {
  const { t, api, refresh, toast } = useApp(),
    { run, busy } = useWork()
  const [open, set] = useState(false),
    [value, write] = useState('')
  return (
    <>
      <Button label={label} mode="soft" action={() => set(true)} />
      {open && (
        <Sheet title={label} close={() => set(false)}>
          {children}
          {input && (
            <Field
              label={input === 'note' ? t('note') : input === 'result' ? t('result') : t('reason')}
              value={value}
              onChangeText={write}
            />
          )}
          <Button
            label={confirm ?? t('confirm')}
            disabled={busy || (!!input && !value.trim())}
            action={() =>
              run(async () => {
                if (work) await work(value)
                else await api.post(path!, input ? { ...body, [input]: value } : body)
                set(false)
                write('')
                toast(t('done'))
                refresh()
              })
            }
          />
        </Sheet>
      )}
    </>
  )
}
export function Select({
  options,
  selected,
  change,
  label,
}: {
  options: readonly string[]
  selected?: string
  change: (v: string) => void
  label?: string
}) {
  const { lang } = useApp()
  return (
    <View style={ui.tight}>
      {label && <Text style={ui.label}>{label}</Text>}
      <View style={ui.row}>
        {options.map((k) => (
          <Chip label={featureText(k, lang)} key={k} selected={k === selected} action={() => change(k)} />
        ))}
      </View>
    </View>
  )
}
export function List<T extends { id: string }>({
  path,
  children,
}: {
  path: string
  children: (item: T) => ReactNode
}) {
  const { t, lang } = useApp(),
    l = pick(lang)
  const listing = /^\/(partner|admin)\/properties(\?|$)/.test(path)
  const [pages, change] = useState<string[]>([])
  const cursor = pages.at(-1)
  const d = useLoad(path + (cursor || ''), async (a) =>
    listing
      ? a.list<T>(path + (path.includes('?') ? '&' : '?') + 'limit=10', cursor)
      : { items: await a.all<T>(path), nextCursor: null },
  )
  if (!d.data) return <Wait {...d} />
  const nav = listing && (
    <View style={ui.between}>
      <Button
        disabled={!cursor}
        mode="soft"
        label={l('上一页', '前へ', 'Previous')}
        action={() => change(pages.slice(0, -1))}
      />
      <Text style={ui.muted}>{pages.length + 1}</Text>
      <Button
        disabled={!d.data.nextCursor}
        mode="soft"
        label={l('下一页', '次へ', 'Next')}
        action={() => change([...pages, d.data!.nextCursor!])}
      />
    </View>
  )
  if (!d.data.items.length)
    return (
      <View style={ui.stack}>
        {nav}
        <EmptyArt />
        <Text style={[ui.muted, { textAlign: 'center' }]}>{t('none')}</Text>
      </View>
    )
  return (
    <>
      {nav}
      {d.data.items.map((row) => (
        <View key={row.id} style={ui.box}>
          {children(row)}
        </View>
      ))}
    </>
  )
}
export function SelectFile({
  label,
  purpose,
  onReady,
  csv = false,
  images = false,
  compact = false,
}: {
  compact?: boolean
  label: string
  purpose: Purpose
  onReady: (key: string) => void | Promise<void>
  csv?: boolean
  images?: boolean
}) {
  const { api } = useApp(),
    { busy, run } = useWork()
  const action = () =>
    run(async () => {
      const type = ['image/jpeg', 'image/png', 'image/webp']
      if (!images) type.push('application/pdf')
      const pick = await Picker.getDocumentAsync({
        type: csv ? 'text/csv' : type,
        copyToCacheDirectory: true,
        base64: false,
      })
      if (pick.canceled || !pick.assets[0]) return
      const asset = pick.assets[0]
      const file = asset.file ?? (await (await fetch(asset.uri)).blob())
      const result = await api.upload(file, purpose, csv ? 'text/csv' : asset.mimeType || file.type)
      await onReady(result.fileKey)
    })
  return compact ? (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      disabled={busy}
      onPress={action}
      style={{
        height: 44,
        width: 40,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: busy ? 0.45 : 1,
      }}
    >
      <Ionicons name="image-outline" size={25} color="--link" />
    </Pressable>
  ) : (
    <Button mode="soft" icon="attach" label={label} disabled={busy} action={action} />
  )
}
export function Attachment({ fileKey, image = false }: { fileKey: string; image?: boolean }) {
  const { t } = useApp()
  const data = useLoad('file' + fileKey, (a) => a.url(fileKey))
  if (!data.data) return <Wait {...data} />
  return image ? (
    <Image resizeMode="contain" style={{ width: '100%', aspectRatio: 1.4 }} source={{ uri: data.data }} />
  ) : (
    <Button label={t('attachment')} mode="link" action={() => void Linking.openURL(data.data!)} />
  )
}
export function ContactFields({ contact, set }: { contact: Contact; set: (c: Contact) => void }) {
  const { t } = useApp()
  return (
    <>
      <Select
        label={t('contact')}
        options={channels}
        selected={contact.method}
        change={(method) => set({ method: method as Channel, value: '' })}
      />
      <Field
        label={t(contact.method)}
        value={contact.value}
        onChangeText={(value) => set({ ...contact, value })}
      />
      {process.env.EXPO_PUBLIC_EDITION !== 'experience' && (
        <Text style={ui.muted}>{t('privateContact')}</Text>
      )}
    </>
  )
}
const day = (n: number) => jstDate(new Date(Date.now() + n * 86400000))
/** Up to three times, each picked from a calendar and a row of hours. */
/** Japanese calendar days, with a numeric keyboard alternative for longer ranges. */
export function DateEntry({
  label,
  value,
  onChange,
  hint,
  optional = false,
}: {
  label: string
  value: string
  onChange: (s: string) => void
  hint?: string
  optional?: boolean
}) {
  const { lang } = useApp(),
    l = pick(lang),
    today = jstDate()
  const [visible, show] = useState(false)
  const valid = isCalendarDate(value) && value >= today
  return (
    <View style={ui.tight}>
      <View style={[ui.between, { alignItems: 'flex-end' }]}>
        <View style={ui.flex}>
          <Field
            label={label}
            placeholder={hint || 'YYYY-MM-DD'}
            value={value}
            keyboardType="number-pad"
            maxLength={10}
            onChangeText={(v) => {
              const digits = v.replace(/\D/g, '').slice(0, 8)
              onChange([digits.slice(0, 4), digits.slice(4, 6), digits.slice(6)].filter(Boolean).join('-'))
            }}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={l('选择日期', '日付を選択', 'Choose date')}
          accessibilityState={{ expanded: visible }}
          onPress={() => show(!visible)}
          style={{
            height: 46,
            width: 46,
            borderRadius: 13,
            backgroundColor: '--tint',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="calendar-outline" color="--link" size={22} />
        </Pressable>
      </View>
      {visible && (
        <Calendar
          value={valid ? value : today}
          min={today}
          set={(d) => {
            onChange(d)
            show(false)
          }}
        />
      )}
      {!valid && !!value && (value.length >= 10 || (!optional && value.length > 7)) && (
        <Text style={ui.muted}>
          {l(
            '请选择今天或之后的有效日期',
            '本日以降の有効な日付を選んでください',
            'Choose today or a later valid date',
          )}
        </Text>
      )}
    </View>
  )
}
export function useTimes() {
  const [slots, set] = useState([day(1) + 'T14:00'])
  const [at, open] = useState(0)
  const { t } = useApp()
  const [date = '', time = ''] = (slots[at] ?? slots[0]!).split('T')
  const edit = (value: string) => set((all) => all.map((x, i) => (i === at ? value : x)))
  const rows = (
    <View style={ui.stack}>
      <Text style={ui.muted}>{t('slotHint')}</Text>
      <View style={ui.row}>
        {slots.map((x, i) => (
          <Chip
            key={i}
            selected={i === at}
            action={() => open(i)}
            label={
              t('slot') +
              ' ' +
              (i + 1) +
              ' · ' +
              Number(x.slice(5, 7)) +
              '/' +
              Number(x.slice(8, 10)) +
              ' ' +
              x.slice(11)
            }
          />
        ))}
        {slots.length < 3 && (
          <Button
            mode="link"
            icon="add"
            label={t('addSlot')}
            action={() => {
              set([...slots, day(slots.length + 1) + 'T14:00'])
              open(slots.length)
            }}
          />
        )}
        {slots.length > 1 && (
          <Button
            mode="link"
            label={'− ' + t('slot') + ' ' + (at + 1)}
            action={() => {
              set(slots.filter((_, i) => i !== at))
              open(0)
            }}
          />
        )}
      </View>
      <Calendar key={at} value={date} min={day(1)} max={day(14)} set={(d) => edit(d + 'T' + time)} />
      <View style={ui.row}>
        {slotTimes.map((x) => (
          <Chip key={x} label={x} selected={x === time} action={() => edit(date + 'T' + x)} />
        ))}
      </View>
    </View>
  )
  return { rows, get: () => slots.map((x) => makeSlot(x)) }
}
export const timeRange = (s: Slot) => tokyoTime(s.startAt) + ' – ' + tokyoTime(s.endAt).slice(11) + ' JST'
