import { useEffect, useRef, useState } from 'react'
import { Modal, useWindowDimensions, type ScrollView as Scroller } from 'react-native'
import {
  costNote,
  withTrip,
  routeSummary,
  isCalendarDate,
  jstDate,
  splitCosts,
  featureText,
  pick,
  replyText,
  yen,
  operationKey,
  type Viewing,
  type ReviewedOffer,
  type Property,
  type School,
  type Breakdown,
  type Contact,
  schoolOf,
  stopOf,
} from '@iesora/shared'
import {
  Chip,
  Button,
  Wait,
  color,
  Field,
  Ionicons,
  Pair,
  Sheet,
  useApp,
  useLoad,
  useWork,
  ui,
} from './base'
import { Command, Select, DateEntry, ContactFields, useTimes } from './Common'
import { Tags, SaveHome } from './Browse'
import { markSeen, useDevice } from './device'
import { demo, localLink, SHARE_ORIGIN } from './session'
import { copyOut, FakeHelp, HomeNotes, MoneyPlan, Surroundings } from './HomeLife'
import { FloorPlan, useRoomEditor } from './FloorPlan'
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
export function Booking({
  p,
  ask,
  close,
  booked,
}: {
  p: Property
  ask: boolean
  close: () => void
  booked?: () => void
}) {
  const { user, t, api, navigate, refresh, toast, lang } = useApp(),
    { busy, run } = useWork()
  const [key] = useState(operationKey)
  const [contact, set] = useState<Contact>({
    method: user?.email ? 'email' : user?.phone ? 'phone' : 'wechat',
    value: ask ? '' : demo ? 'iesora_demo' : user?.email || user?.phone || '',
  })
  const [message, write] = useState(ask ? t('sampleQuestion') : '')
  const [mode, change] = useState('online')
  const times = useTimes()
  return (
    <Sheet title={t(ask ? 'inquire' : 'reserve')} close={close}>
      <Text style={ui.note}>
        {p.title} · {p.agent.company}
      </Text>
      {demo && (
        <Text style={ui.muted}>
          {pick(lang)(
            '本机演示，可用示例微信。不保存联系方式，也不会发送。',
            '見学のデモです。連絡先は保存・送信しません。',
            'Try the example WeChat ID. Contact details are neither stored nor sent.',
          )}
        </Text>
      )}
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
              if (booked) booked()
              else navigate({ tab: 'me', sub: 'viewings' })
              toast(
                demo
                  ? pick(lang)(
                      '已在本机记下预约',
                      '端末に見学予定を保存しました',
                      'Demo viewing saved on this device',
                    )
                  : t('booked'),
              )
            }
            refresh()
          })
        }
      />
    </Sheet>
  )
}
export function ApplicationForm({ p, close }: { p: Property; close: () => void }) {
  const { t, api, lang, navigate, refresh } = useApp(),
    { busy, run } = useWork(),
    l = pick(lang)
  const offer = useLoad('private-offer-' + p.id, (a) =>
    a.get<ReviewedOffer>('/me/properties/' + p.id + '/offer'),
  )
  const visits = useLoad('my-viewings', (a) => a.all<Viewing>('/me/viewings'))
  const viewing = visits.data?.find(
    (v) => v.propertyId === p.id && ['confirmed', 'completed'].includes(v.status),
  )
  const [key] = useState(operationKey)
  const [date, setDate] = useState(''),
    [skip, choose] = useState(''),
    [number, setCount] = useState('1'),
    [msg, write] = useState(''),
    [agree, check] = useState(false)
  const [version, verify] = useState<string>()
  const current = offer.data,
    confirming = current && version === current.version
  const other = l('其他原因', 'その他の理由', 'Another reason')
  const insufficient =
    (!viewing && !skip) ||
    !isCalendarDate(date) ||
    date < jstDate() ||
    !Number.isInteger(+number) ||
    +number < 1 ||
    +number > 30
  const submit = () =>
    run(async () => {
      if (!current || !confirming || !agree || insufficient) return
      try {
        const r = await api.apply(
          p.id,
          {
            feeVersion: version,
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
      } catch (error) {
        verify(undefined)
        check(false)
        offer.retry()
        throw error
      }
    })
  const caution = l(
    '可多人同时申请。中介受理后进入审核，提交不会保留房源，也不会扣费。',
    '同時申込が可能です。受付後に審査が始まります。申込による物件の確保や支払いはありません。',
    'Multiple applications are welcome. Submission does not reserve the home or charge you. Review starts once accepted.',
  )
  return (
    <Sheet
      page={confirming ? 'review' : 'details'}
      title={confirming ? l('最后核对', '最終確認', 'Final review') : t('leaseApply')}
      close={close}
      foot={
        current && visits.data ? (
          confirming ? (
            <View style={[ui.between, ui.flex]}>
              <Button
                label={t('change')}
                mode="link"
                disabled={busy}
                action={() => {
                  verify(undefined)
                  check(false)
                }}
              />
              <Button
                wide
                label={t('submitApplication')}
                mode="accent"
                disabled={busy || !agree || insufficient}
                action={submit}
              />
            </View>
          ) : (
            <Button
              wide
              label={l('核对费用和资料', '費用と内容を確認', 'Review costs & details')}
              disabled={insufficient}
              action={() => verify(current.version)}
            />
          )
        ) : undefined
      }
    >
      <Text style={ui.h3}>{p.title}</Text>
      <Text style={ui.note}>{caution}</Text>
      {!current ? (
        <Wait {...offer} />
      ) : !visits.data ? (
        <Wait {...visits} />
      ) : confirming ? (
        <View style={ui.stack}>
          {!agree && (
            <Text style={ui.muted}>
              {l(
                '请核对下方费用和资料，在明细末尾勾选确认。',
                '費用と内容を確認し、明細の最後にチェックしてください。',
                'Review the details, then confirm at the end of the breakdown.',
              )}
            </Text>
          )}
          <Pair label={t('moveIn')} value={date} />
          <Pair label={t('occupants')} value={number} />
          <Text style={ui.text}>
            {viewing
              ? t('viewed')
              : t('skipReason') + ' · ' + (skip === 'other' ? other : featureText(skip, lang))}
          </Text>
          {!!msg && <Text style={ui.muted}>{msg}</Text>}
          <Pair bold label={t('monthly')} value={yen(current.rent + current.mgmtFee)} />
          {current.quoteId && (
            <Text style={ui.note}>
              {l('本次中介报价', '今回の見積もり', 'Agent quote')} · {current.startDate} {current.note}
            </Text>
          )}
          <Costs value={current.costs} />
          <View style={ui.row}>
            <Switch value={agree} onValueChange={check} accessibilityLabel={t('consent')} />
            <Text style={[ui.text, ui.flex]}>{t('consent')}</Text>
          </View>
        </View>
      ) : (
        <>
          <Pair label={t('monthly')} value={yen(current.rent + current.mgmtFee)} />
          <Pair
            label={t(current.costs.unconfirmed.length ? 'partial' : 'initial')}
            value={yen(current.costs.total)}
          />
          {viewing ? (
            <Text style={ui.text}>{t('viewed')}</Text>
          ) : (
            <View style={ui.tight}>
              <Text style={ui.label}>{t('skipReason')}</Text>
              <View style={ui.row}>
                {['abroad', 'other'].map((v) => (
                  <Chip
                    key={v}
                    label={v === 'other' ? other : featureText(v, lang)}
                    selected={skip === v}
                    action={() => choose(v)}
                  />
                ))}
              </View>
            </View>
          )}
          <DateEntry label={t('moveIn')} value={date} onChange={setDate} />
          {!!current.startDate && (
            <Button
              mode="link"
              label={l('采用报价起租日', '見積もりの日付', 'Use quoted date') + ' ' + current.startDate}
              action={() => setDate(current.startDate!)}
            />
          )}
          <Field label={t('occupants')} value={number} onChangeText={setCount} keyboardType="number-pad" />
          <Field label={t('note')} value={msg} maxLength={2000} onChangeText={write} />
        </>
      )}
    </Sheet>
  )
}
/** Full screen, one picture at a time. */
function Viewer({ p, close, initial }: { p: Property; close: () => void; initial: number }) {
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
            <NativeGallery p={p} large initial={initial} press={close} />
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
  destination,
}: {
  p: Property
  trip?: NonNullable<Property['trip']>
  destination?: string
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
      <NativeGallery p={p} large inset={look === 'b' ? 26 : 0} press={zoom} />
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
                  ? destination
                    ? l(' 分到目的地', ' 分で目的地', ' min to destination')
                    : l(' 分到学校', ' 分で学校', ' min to campus')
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
          <SunRoom p={p} plain style={{ width: 112, height: 112 }} />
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
export function ShareHome({ id }: { id: string }) {
  const { lang, toast } = useApp(),
    l = pick(lang)
  const [fallback, display] = useState(false)
  const url = SHARE_ORIGIN + (demo ? '/listing/?id=' : '/rent/') + encodeURIComponent(id)
  const label = l('分享房源', '物件を共有', 'Share home')
  const hint = l(
    '本机开发链接，只能在本机打开。',
    'この開発用リンクはローカル専用です。',
    'This development link is local to this device.',
  )
  const share = async () => {
    try {
      const copied = await copyOut(url)
      if (copied)
        toast(localLink ? hint : l('房源链接已复制', '物件リンクをコピーしました', 'Home link copied'))
    } catch {
      display(true)
    }
  }
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={10}
        onPress={() => {
          if (localLink) display(true)
          else void share()
        }}
      >
        <Ionicons name="share-outline" size={23} color="--bar-ink" />
      </Pressable>
      {fallback && (
        <Sheet title={label} close={() => display(false)}>
          {localLink && <Text style={ui.note}>{hint}</Text>}
          <Text selectable style={ui.text}>
            {url}
          </Text>
          <Button
            icon="share-outline"
            label={l('复制或分享链接', 'コピー・共有', 'Copy or share')}
            action={() => void share()}
          />
        </Sheet>
      )}
    </>
  )
}
export function Detail({
  p,
  fees,
  schoolId,
  renderApplication,
}: {
  p: Property
  fees: Breakdown
  schoolId?: string
  renderApplication?: (close: () => void) => React.ReactNode
}) {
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
  const pin = useDevice().discovery?.target
  const target = schoolId ? undefined : pin
  const school = target ? undefined : (chosen.data ?? p.firstSchool ?? undefined)
  const trip = target ? withTrip(p, target).trip : tripTo(p, school)
  const student = !user || user.role === 'student'
  const body = useRef<Scroller>(null)
  const mapY = useRef(0)
  const studio = useRoomEditor(p)
  return (
    <View style={ui.flex}>
      {studio.modal}
      <ScrollView ref={body} contentContainerStyle={ui.body}>
        <Top p={p} trip={trip} zoom={zoom} destination={target?.name} />
        {studio.entry}
        <View style={ui.tight}>
          <View style={ui.between}>
            <Text
              accessibilityRole="header"
              style={[ui.h1, ui.flex, { fontSize: 23, lineHeight: 31 }]}
              numberOfLines={2}
            >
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
            {stopOf(p, lang)} · {t('walk')} {p.walkMin} {t('minUnit')}
            {schoolOf(p, lang) ? ' · ' + schoolOf(p, lang) : ''}
          </Text>
          {look !== 'd' && <SunTag p={p} />}
        </View>
        {trip && target && (
          <View style={ui.tight}>
            <Text style={ui.h3}>
              {target.name} · {routeSummary({ ...p, trip }, lang).split(' · ')[0]}
            </Text>
            {look !== 'd' && <Belt trip={trip} names />}
          </View>
        )}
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
        <SunPlan p={p} model={studio.model} onOpen={studio.open} />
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
              !user && !demo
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
          {demo ? (
            <Text style={ui.muted}>
              {l('虚构房源与中介，仅供体验', '架空の物件・会社です', 'Sample home and agency')}
            </Text>
          ) : (
            <Text style={ui.muted}>{p.agent.licenseNo}</Text>
          )}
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
        <MapView p={p} schoolId={schoolId} pin={target} />
        <FloorPlan p={p} model={studio.model} open={() => studio.open()} photo={zoom} />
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
                disabled={busy}
                action={() => {
                  if (requireStudent())
                    run(async () => {
                      const result = await api.inquire(p.id)
                      navigate({ tab: 'messages', id: result.threadId })
                    })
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
            {demo
              ? l(
                  '仅在本机模拟，不会联系中介。',
                  '端末内のデモです。会社に送信されません。',
                  'Local demo. No agent will be contacted.',
                )
              : l(
                  '中介看不到你的电话和邮箱，除非你自己写。',
                  '電話番号やメールは、自分で書かない限り不動産会社に見えません。',
                  'The agent cannot see your phone or email unless you share it.',
                )}
          </Text>
        </View>
      )}
      {photo !== undefined && <Viewer p={p} initial={photo} close={() => zoom(undefined)} />}
      {dialog === 'fees' && (
        <Sheet title={t('fees')} close={close}>
          <Text style={ui.note}>{t('readOnly')}</Text>
          <Costs value={fees} />
        </Sheet>
      )}
      {(dialog === 'ask' || dialog === 'view') && <Booking close={close} p={p} ask={dialog === 'ask'} />}
      {dialog === 'apply' &&
        (renderApplication ? renderApplication(close) : <ApplicationForm close={close} p={p} />)}
    </View>
  )
}
