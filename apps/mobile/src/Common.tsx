import { useState, type ReactNode } from 'react'
import { Image, Linking } from 'react-native'
import { Text, View } from './native'
import * as Picker from 'expo-document-picker'
import {
  channels,
  featureText,
  jstDate,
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
  const { t } = useApp()
  const d = useLoad(path, (a) => a.all<T>(path))
  if (!d.data) return <Wait {...d} />
  if (!d.data.length)
    return (
      <View style={ui.stack}>
        <EmptyArt />
        <Text style={[ui.muted, { textAlign: 'center' }]}>{t('none')}</Text>
      </View>
    )
  return (
    <>
      {d.data.map((row) => (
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
}: {
  label: string
  purpose: Purpose
  onReady: (key: string) => void | Promise<void>
  csv?: boolean
  images?: boolean
}) {
  const { api } = useApp(),
    { busy, run } = useWork()
  return (
    <Button
      mode="soft"
      icon="attach"
      label={label}
      disabled={busy}
      action={() =>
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
      }
    />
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
      <Text style={ui.muted}>{t('privateContact')}</Text>
    </>
  )
}
const day = (n: number) => jstDate(new Date(Date.now() + n * 86400000))
/** Up to three times, each picked from a calendar and a row of hours. */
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
