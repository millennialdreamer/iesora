import { useEffect, useRef, useState } from 'react'
import { Modal, useWindowDimensions, type ScrollView as Scroller } from 'react-native'
import {
  costNote,
  splitCosts,
  featureText,
  pick,
  replyText,
  yen,
  operationKey,
  type Viewing,
  type Property,
  type School,
  type Breakdown,
  type Contact,
  schoolOf,
  stopOf,
} from '@iesora/shared'
import { Button, color, Field, Ionicons, Pair, Sheet, useApp, useLoad, useWork, ui } from './base'
import { Command, Select, ContactFields, useTimes } from './Common'
import { Tags, SaveHome } from './Browse'
import { markSeen } from './device'
import { FakeHelp, HomeNotes, MoneyPlan, Surroundings } from './HomeLife'
import { FloorPlan } from './FloorPlan'
import { MapView } from './MapView'
import { Pressable, SafeAreaView, ScrollView, Text, View, Switch, useSkin } from './native'
import { Belt, SchoolWay, SunPlan, SunRoom, SunTag, tripTo } from './looks/Sun'
import { StatusPills } from './NativeAtlasCard'
import { NativeGallery } from './NativeAtlasPhoto'
export function Costs({ value }: { value: Breakdown }) {
  const { t, lang } = useApp()
  const rent = value.items.find((x) => x.code === 'firstRent')?.amount ?? undefined
  if (!value.items.length) return <Text style={ui.muted}>{t('askAgent')}</Text>
  return (
    <View style={ui.stack}>
      <View style={[ui.note, ui.tight]}>
        {splitCosts(value, lang).map((x) => (
          <Pair key={x.key} label={x.title + ' · ' + x.hint} value={yen(x.amount)} />
        ))}
      </View>
      {value.items.map((f, i) => (
        <View key={i}>
          <Pair
            strong
            label={(f.label || t(f.code)) + (f.refundable && f.amount !== 0 ? ' · ' + t('refundable') : '')}
            value={(f.amount !== null ? yen(f.amount) : '') + (!f.confirmed ? ' ' + t('askAgent') : '')}
          />
          <Text style={ui.muted}>{costNote(f, rent, lang)}</Text>
        </View>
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
        disabled={busy || (!ask && !contact.value)}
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
/** Full screen, one picture at a time. */
function Viewer({ p, close }: { p: Property; close: () => void }) {
  const { t } = useApp()
  return (
    <Modal visible animationType="fade" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#0b1412' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('close')}
          onPress={close}
          hitSlop={10}
          style={{ alignSelf: 'flex-end', padding: 16 }}
        >
          <Ionicons name="close" size={28} color="white" />
        </Pressable>
        <View style={[ui.flex, { justifyContent: 'center' }]}>
          <View style={{ width: '100%', aspectRatio: 1 }}>
            <NativeGallery p={p} large press={close} />
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  )
}
/** The first thing seen: a photo, set the way each appearance would. */
function Top({
  p,
  trip,
  zoom,
}: {
  p: Property
  trip?: NonNullable<Property['trip']>
  zoom: (i: number) => void
}) {
  const { width, height } = useWindowDimensions()
  const { look } = useSkin()
  const { lang } = useApp()
  const l = pick(lang)
  const wide = Math.min(width, 790)
  const tall = Math.min(430, height * 0.5, wide * 0.86)
  const edge = { marginHorizontal: -18, marginTop: -12 }
  const photo = (
    <>
      <NativeGallery p={p} large press={zoom} />
      <SaveHome p={p} />
    </>
  )
  if (look === 'c') {
    const w = wide - 84
    return (
      <View
        style={[
          edge,
          { backgroundColor: '--bar', alignItems: 'center', paddingTop: 22, paddingBottom: 24 },
        ]}
      >
        <View
          style={{
            width: w,
            height: Math.min(w * 1.02, height * 0.52),
            borderWidth: 5,
            borderColor: '--edge',
            borderTopLeftRadius: w / 2,
            borderTopRightRadius: w / 2,
            overflow: 'hidden',
          }}
        >
          <NativeGallery p={p} large press={zoom} />
        </View>
        <View style={{ width: w + 26, height: 10, backgroundColor: '--edge' }} />
        <SaveHome p={p} />
      </View>
    )
  }
  if (look === 'd')
    return (
      <View style={edge}>
        <View
          style={{ backgroundColor: '--bar', paddingHorizontal: 18, paddingTop: 12, paddingBottom: 14 }}
        >
          <View style={[ui.between, { alignItems: 'flex-end' }]}>
            <Text style={{ color: '--sun', fontFamily: 'number', fontSize: 56, lineHeight: 66 }}>
              {trip?.minutes ?? p.walkMin}
              <Text style={{ color: '--bar-ink', fontSize: 17 }}>
                {trip
                  ? l(' 分到学校', ' 分で学校', ' min to campus')
                  : l(' 分到车站', ' 分で駅', ' min to station')}
              </Text>
            </Text>
            <View style={{ paddingBottom: 10 }}>
              <SunTag p={p} />
            </View>
          </View>
        </View>
        <View style={{ height: tall * 0.86 }}>{photo}</View>
        {trip && (
          <View style={{ paddingHorizontal: 18, paddingTop: 16 }}>
            <Belt trip={trip} names />
          </View>
        )}
      </View>
    )
  if (look === 'a')
    return (
      <View style={[edge, { gap: 0 }]}>
        <View style={{ height: tall }}>{photo}</View>
        <View
          style={{
            alignSelf: 'flex-end',
            marginTop: -86,
            marginRight: 18,
            padding: 7,
            backgroundColor: '--panel',
          }}
        >
          <SunRoom orientation={p.orientation} plain style={{ width: 112, height: 112 }} />
        </View>
      </View>
    )
  return (
    <View style={edge}>
      <View style={{ height: tall }}>{photo}</View>
      <View
        style={{
          height: 26,
          marginTop: -26,
          borderTopLeftRadius: 26,
          borderTopRightRadius: 26,
          backgroundColor: '--panel',
        }}
      />
    </View>
  )
}
export function Detail({ p, fees, schoolId }: { p: Property; fees: Breakdown; schoolId?: string }) {
  const { t, user, api, requireStudent, lang, navigate, login } = useApp(),
    { run, busy } = useWork()
  const [dialog, show] = useState<'ask' | 'view' | 'fees' | 'apply'>()
  const [translation, set] = useState(''),
    [photo, zoom] = useState<number>()
  const l = pick(lang)
  const reply = replyText(p.agent, lang)
  useEffect(() => markSeen(p.id), [p.id])
  const close = () => show(undefined)
  const { look } = useSkin()
  const chosen = useLoad('detail-school/' + schoolId, (api) =>
    schoolId ? api.get<School>('/schools/' + encodeURIComponent(schoolId)) : Promise.resolve(null),
  )
  const school = chosen.data ?? p.firstSchool ?? undefined
  const trip = tripTo(p, school)
  const student = !user || user.role === 'student'
  const body = useRef<Scroller>(null)
  const mapY = useRef(0)
  return (
    <View style={ui.flex}>
      <ScrollView ref={body} contentContainerStyle={ui.body}>
        <Top p={p} trip={trip} zoom={zoom} />
        <View style={ui.tight}>
          <View style={ui.between}>
            <Text accessibilityRole="header" style={[ui.h1, ui.flex]}>
              {p.title}
            </Text>
            <Button
              label={t('map')}
              mode="link"
              icon="map-outline"
              action={() => body.current?.scrollTo({ y: Math.max(0, mapY.current - 12), animated: true })}
            />
          </View>
          <Text style={ui.text}>
            {stopOf(p, lang)} · {t('walk')} {p.walkMin} {t('minUnit')} · {schoolOf(p, lang)}
          </Text>
          {look !== 'd' && <SunTag p={p} />}
        </View>
        {trip && school && look !== 'd' && <SchoolWay trip={trip} school={school} />}
        <StatusPills p={p} />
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
        <SunPlan p={p} />
        <MoneyPlan p={p} fees={fees} />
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
          {!!reply && <Text style={[ui.label, { color: color.orange }]}>{reply}</Text>}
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
        <FloorPlan p={p} />
        <Surroundings p={p} />
        {student && <HomeNotes p={p} />}
        <FakeHelp />
        {user && (
          <Command
            label={l('举报这套房源', 'この物件を通報', 'Report this listing')}
            input="note"
            work={(note) =>
              api.post('/reports', {
                targetType: 'property',
                targetId: p.id,
                reason: 'fake_listing',
                note,
                evidenceKeys: [],
              })
            }
          />
        )}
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
        <View style={[ui.tight, ui.line, { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 12 }]}>
          <View style={ui.between}>
            <View>
              <Text style={ui.h3}>
                {yen(p.monthly)}
                <Text style={ui.muted}> / {t('month')}</Text>
              </Text>
              <Text style={ui.muted}>
                {l('入住 ', '初期 ', 'Move-in ')}
                {fees.items.length && !fees.unconfirmed.length ? yen(fees.total) : t('askAgent')}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, flexShrink: 1 }}>
              <Button
                mode="soft"
                label={t('inquire')}
                action={() => {
                  if (requireStudent()) show('ask')
                }}
              />
              <Button
                mode="accent"
                label={t('reserve')}
                action={() => {
                  if (requireStudent()) show('view')
                }}
              />
            </View>
          </View>
          <Text style={[ui.muted, { fontSize: 11.5, lineHeight: 16 }]}>
            {l(
              '中介看不到你的电话和邮箱，除非你自己写。',
              '電話番号やメールは、自分で書かない限り不動産会社に見えません。',
              'The agent cannot see your phone or email unless you share it.',
            )}
          </Text>
        </View>
      )}
      {photo !== undefined && <Viewer p={p} close={() => zoom(undefined)} />}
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
