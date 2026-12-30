import { useRef, useState } from 'react'
import { Image, View, Text, ScrollView, Switch } from 'react-native'
import {
  featureText,
  yen,
  operationKey,
  type Viewing,
  type Property,
  type Breakdown,
  type Contact,
} from '@iesora/shared'
import { Button, Chip, Field, Pair, Sheet, useApp, useLoad, useWork, ui } from './base'
import { Select, ContactFields, useTimes } from './Common'
import { Tags, SaveHome } from './Browse'
import { MapView } from './MapView'
import { NativeAtlasPhoto } from './NativeAtlasPhoto'
export function Costs({ value }: { value: Breakdown }) {
  const { t } = useApp()
  if (!value.items.length) return <Text style={ui.muted}>{t('askAgent')}</Text>
  return (
    <View style={ui.stack}>
      {value.items.map((f, i) => (
        <Pair
          key={i}
          label={(f.label || t(f.code)) + (f.refundable ? ' · ' + t('refundable') : '')}
          value={(f.amount !== null ? yen(f.amount) : '') + (!f.confirmed ? ' ' + t('askAgent') : '')}
        />
      ))}
      <Pair bold label={t(value.unconfirmed.length ? 'partial' : 'initial')} value={yen(value.total)} />
      <Text style={ui.muted}>{t('feeTip')}</Text>
    </View>
  )
}
function Booking({ p, ask, close }: { p: Property; ask: boolean; close: () => void }) {
  const { user, t, api, navigate, refresh, toast } = useApp(),
    { busy, run } = useWork()
  const [key] = useState(operationKey)
  const [contact, set] = useState<Contact>({
    method: user?.email ? 'email' : user?.phone ? 'phone' : 'wechat',
    value: ask ? '' : user?.email || user?.phone || '',
  })
  const [message, write] = useState(ask ? t('sampleQuestion') : '')
  const [mode, change] = useState('online')
  const times = useTimes()
  return (
    <Sheet title={t(ask ? 'inquire' : 'reserve')} close={close}>
      <Text style={ui.note}>
        {p.title} · {p.agent.company}
      </Text>
      {!ask && (
        <>
          <Select options={['online', 'onsite']} selected={mode} change={change} />
          {times.rows}
        </>
      )}
      <Field label={t(ask ? 'question' : 'note')} value={message} onChangeText={write} multiline />
      {ask && <Text style={ui.muted}>{t('optional')}</Text>}
      <ContactFields contact={contact} set={set} />
      <Button
        label={t(ask ? 'send' : 'book')}
        disabled={busy || (!ask && (!contact.value || times.invalid))}
        action={() =>
          run(async () => {
            if (ask) {
              const q = await api.inquire(p.id, message, contact.value ? contact : undefined, key)
              close()
              navigate({ tab: 'messages', id: q.threadId })
            } else {
              await api.reserve(
                p.id,
                times.get(),
                contact.method,
                contact.value,
                mode === 'online' ? 'online' : 'onsite',
                message,
                key,
              )
              close()
              navigate({ tab: 'me', sub: 'viewings' })
              toast(t('booked'))
            }
            refresh()
          })
        }
      />
    </Sheet>
  )
}
function ApplicationForm({ p, close }: { p: Property; close: () => void }) {
  const { t, api, navigate, refresh } = useApp(),
    { busy, run } = useWork()
  const data = useLoad('my-viewings', (a) => a.all<Viewing>('/me/viewings'))
  const viewing = data.data?.find(
    (v) => v.propertyId === p.id && ['confirmed', 'completed'].includes(v.status),
  )
  const [key] = useState(operationKey)
  const [date, setDate] = useState(''),
    [skip, choose] = useState(''),
    [number, setCount] = useState('1'),
    [msg, write] = useState(''),
    [agree, check] = useState(false)
  return (
    <Sheet title={t('leaseApply')} close={close}>
      <Text style={ui.note}>
        {p.title} · {yen(p.monthly)}
      </Text>
      {viewing ? (
        <Text style={ui.text}>{t('viewed')}</Text>
      ) : (
        <Select options={['abroad', 'other']} label={t('skipReason')} selected={skip} change={choose} />
      )}
      <Field label={t('moveIn')} placeholder="YYYY-MM-DD" value={date} onChangeText={setDate} />
      <Field label={t('occupants')} value={number} onChangeText={setCount} keyboardType="number-pad" />
      <Field label={t('note')} value={msg} onChangeText={write} />
      <View style={ui.row}>
        <Switch value={agree} onValueChange={check} accessibilityLabel={t('consent')} />
        <Text style={[ui.text, ui.flex]}>{t('consent')}</Text>
      </View>
      <Button
        mode="accent"
        label={t('submitApplication')}
        disabled={busy || !agree || !date || (!viewing && !skip)}
        action={() =>
          run(async () => {
            const r = await api.apply(
              p.id,
              {
                viewingId: viewing?.id,
                skipViewingReason: viewing ? undefined : skip === 'abroad' ? 'overseas' : 'other',
                desiredMoveInDate: date,
                occupants: Number(number),
                message: msg || undefined,
              },
              key,
            )
            refresh()
            close()
            navigate({ tab: 'me', sub: 'leases', id: r.application.id })
          })
        }
      />
    </Sheet>
  )
}
export function Detail({ p, fees, schoolId }: { p: Property; fees: Breakdown; schoolId?: string }) {
  const { t, user, api, requireStudent, lang, navigate, login } = useApp(),
    { run, busy } = useWork()
  const [dialog, show] = useState<'ask' | 'view' | 'fees' | 'apply'>()
  const [translation, set] = useState(''),
    [photo, select] = useState(0)
  const close = () => show(undefined)
  const student = !user || user.role === 'student'
  const body = useRef<ScrollView>(null)
  const mapY = useRef(0)
  return (
    <View style={ui.flex}>
      <ScrollView ref={body} contentContainerStyle={ui.body}>
        <View style={ui.img}>
          {p.photos[photo] ? (
            <Image source={{ uri: api.asset(p.photos[photo].url) }} style={ui.img} />
          ) : (
            <NativeAtlasPhoto p={p} large />
          )}
          <SaveHome p={p} />
        </View>
        {p.photos.length > 1 && (
          <View style={ui.row}>
            {p.photos.map((f, i) => (
              <Chip
                label={t(f.kind === 'floorplan' ? 'floorplan' : 'photos') + ' ' + (i + 1)}
                key={f.fileKey}
                selected={photo === i}
                action={() => select(i)}
              />
            ))}
          </View>
        )}
        <View style={ui.tight}>
          <View style={ui.between}>
            <Text style={[ui.h1, ui.flex]}>{p.title}</Text>
            <Button
              label={t('map')}
              mode="link"
              icon="map-outline"
              action={() => body.current?.scrollTo({ y: Math.max(0, mapY.current - 12), animated: true })}
            />
          </View>
          <Text style={ui.text}>
            {p.nearestStation} · {t('walk')} {p.walkMin} {t('minUnit')} · {p.school}
          </Text>
        </View>
        <Tags p={p} />
        <View style={ui.box}>
          <Pair bold label={t('monthly')} value={yen(p.monthly)} />
          <Pair label={t('rent')} value={yen(p.rent)} />
          <Pair label={t('mgmtFee')} value={yen(p.mgmtFee)} />
          <Pair
            bold
            label={t(fees.unconfirmed.length ? 'partial' : 'initial')}
            value={fees.items.length ? yen(fees.total) : t('askAgent')}
          />
          <Button label={t('viewCosts')} mode="soft" action={() => show('fees')} />
        </View>
        <View style={ui.box}>
          <Pair label={t('layout')} value={p.layout + ' · ' + p.sizeSqm + ' m²'} />
          <Pair label={t('orientation')} value={featureText(p.orientation ?? '—', lang)} />
          <Pair label={t('structure')} value={featureText(p.structure ?? '—', lang)} />
          <Pair label={t('floor')} value={p.floor + ' / ' + p.totalFloors} />
          <Pair label={t('builtYear')} value={String(p.builtYear ?? '—')} />
        </View>
        <View style={ui.between}>
          <Text style={ui.h2}>{t('description')}</Text>
          <Button
            label={t(translation ? 'original' : 'translate')}
            mode="soft"
            disabled={busy}
            action={() =>
              !user
                ? login()
                : run(async () => set(translation ? '' : (await api.translate(p.id, lang)).text))
            }
          />
        </View>
        <Text style={ui.text}>{translation || p.description}</Text>
        <View style={ui.box}>
          <Text style={ui.h3}>
            {p.agent.company} · {t(p.agent.verified ? 'verified' : 'unverified')}
          </Text>
          <Text style={ui.muted}>{p.agent.licenseNo}</Text>
          <Pair label={t('credit')} value={String(p.agent.creditScore)} />
          <Pair label={t('rating')} value={String(p.agent.rating || '—')} />
          <Pair label={t('deals')} value={String(p.agent.dealCount)} />
          <Button
            label={t('agentProfile')}
            action={() => navigate({ tab: 'me', sub: 'agents', id: p.agent.id })}
            mode="link"
          />
        </View>
        <Text
          onLayout={(e) => {
            mapY.current = e.nativeEvent.layout.y
          }}
          style={ui.h3}
        >
          {t('map')}
        </Text>
        <Text style={ui.muted}>{p.addressPublic}</Text>
        <MapView p={p} schoolId={schoolId} />
        {student && (
          <Button
            label={t('leaseApply')}
            mode="soft"
            action={() => {
              if (requireStudent()) show('apply')
            }}
          />
        )}
      </ScrollView>
      {student && (
        <View style={[ui.row, ui.line, { padding: 14 }]}>
          <Button
            wide
            label={t('inquire')}
            action={() => {
              if (requireStudent()) show('ask')
            }}
          />
          <Button
            wide
            mode="accent"
            label={t('reserve')}
            action={() => {
              if (requireStudent()) show('view')
            }}
          />
        </View>
      )}
      {dialog === 'fees' && (
        <Sheet title={t('fees')} close={close}>
          <Text style={ui.note}>{t('readOnly')}</Text>
          <Costs value={fees} />
        </Sheet>
      )}
      {(dialog === 'ask' || dialog === 'view') && <Booking close={close} p={p} ask={dialog === 'ask'} />}
      {dialog === 'apply' && <ApplicationForm close={close} p={p} />}
    </View>
  )
}
