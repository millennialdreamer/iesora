import { useState, type ReactNode } from 'react'
import { StyleSheet, useWindowDimensions, type ViewStyle } from 'react-native'
import { Pressable, Text, View, useSkin } from './native'
import { Belt, SunRoom, SunTag } from './looks/Sun'
import {
  budgetGap,
  confirmedText,
  eligibility,
  eligibleText,
  knownInitial,
  localized,
  pick,
  replyText,
  tripText,
  yen,
  type Offer,
  type Property,
} from '@iesora/shared'
import { Ionicons, Sheet, ui, useApp, useLoad, Wait } from './base'
import { SaveHome } from './Browse'
import { Costs } from './Detail'
import { hideHome, useDevice } from './device'
import { NativeGallery } from './NativeAtlasPhoto'
import { atlasLabels, danger, green, muted, navy } from './NativeAtlasTexts'

/** Can I rent it, when was it last confirmed, what does it save, how fast is the agent. */
export function StatusPills({ p }: { p: Property & { offers?: Offer[] } }) {
  const { lang, open } = useApp()
  const { profile } = useDevice()
  const [offers, show] = useState(false)
  const l = pick(lang)
  const seen = confirmedText(p, lang)
  const can = profile && eligibility(profile, p)
  const pill = (text: string, tone?: 'good' | 'ask' | 'old') => (
    <Text
      key={text}
      numberOfLines={1}
      style={[s.pill, tone === 'good' && s.good, tone === 'ask' && s.ask, tone === 'old' && s.old]}
    >
      {text}
    </Text>
  )
  const reply = replyText(p.agent, lang)
  return (
    <View style={s.pills}>
      {can && pill(eligibleText(can, lang), can.ok ? 'good' : 'ask')}
      {pill(seen.text, seen.old ? 'old' : undefined)}
      {(p.savings ?? 0) > 1 &&
        pill(l('省钱 ' + p.savings + ' 星', '節約度' + p.savings, 'Savings ' + p.savings + '/3'), 'good')}
      {!!reply && pill(reply)}
      {p.offers && (
        <Pressable accessibilityRole="button" onPress={() => show(true)}>
          {pill(
            l(
              p.offers.length + ' 家中介都有',
              p.offers.length + '社が掲載',
              p.offers.length + ' agencies',
            ) + ' ›',
          )}
        </Pressable>
      )}
      {offers && (
        <Sheet
          title={l('同一套房，不同中介', '同じ部屋を扱う会社', 'Same home, different agencies')}
          close={() => show(false)}
        >
          {p.offers?.map((o) => (
            <Pressable
              key={o.id}
              accessibilityRole="button"
              style={ui.box}
              onPress={() => {
                show(false)
                open({ ...p, id: o.id })
              }}
            >
              <View style={ui.between}>
                <Text style={ui.h3}>{o.company}</Text>
                <Text style={ui.label}>
                  {o.initial === undefined
                    ? yen(o.monthly)
                    : l('入住 ', '初期 ', 'Move-in ') + yen(o.initial)}
                </Text>
              </View>
              {!!replyText(o, lang) && <Text style={ui.muted}>{replyText(o, lang)}</Text>}
            </Pressable>
          ))}
        </Sheet>
      )}
    </View>
  )
}
type Props = {
  p: Property
  ceiling?: number
  wanted: string[]
  picked: boolean
  showCosts: () => void
  toggle: () => void
  pin?: () => void
}

const frame: Record<string, ViewStyle> = {
  b: { borderRadius: 16 },
  c: { borderRadius: 16, borderWidth: 3, borderColor: '--edge' },
}
export function NativeAtlasCard({ p, wanted, ceiling, picked, toggle, showCosts, pin }: Props) {
  const { look } = useSkin()
  const { t, lang, open } = useApp()
  const { width, height } = useWindowDimensions()
  const narrow = width < 370 || (!pin && width > height && width < 885)
  const a = atlasLabels(lang)
  const initial = knownInitial(p)
  const gap = budgetGap(p, ceiling)
  const over = gap !== undefined && gap < 0
  const statusColor = initial === undefined ? muted : over ? danger : green
  const stop = p.stations.find((s) => wanted.includes(s.stationId)) ?? p.stations[0]
  const station = stop?.station
  const name = station ? localized(station, lang) : p.nearestStation
  const stationName = lang === 'zh' && !name.endsWith('站') ? name + '站' : name
  const details = p.layout + ' · ' + p.sizeSqm + ' m²'
  const tools = (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={pick(lang)('不要这套', '表示しない', 'Hide this home') + ' · ' + p.title}
        hitSlop={7}
        onPress={() => hideHome(p.id)}
      >
        <Ionicons name="eye-off-outline" size={18} color={muted} />
      </Pressable>
      <SaveHome p={p} inline />
    </>
  )
  const title = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('details') + ' · ' + p.title}
      onPress={() => open(p)}
      style={ui.flex}
    >
      <Text numberOfLines={1} style={[s.title, look === 'a' && { fontFamily: 'display', fontSize: 18 }]}>
        {p.title}
      </Text>
    </Pressable>
  )
  const price = (
    <Text numberOfLines={1} adjustsFontSizeToFit style={s.meta}>
      <Text style={[s.price, narrow && !pin && { fontSize: 19 }]}>{yen(p.monthly)}</Text>
      {' / ' + t('month') + '  '}
      <Text style={s.walk}>{t('includeFee')}</Text>
    </Text>
  )
  const facts = (
    <>
      <Text style={s.meta} numberOfLines={1} adjustsFontSizeToFit>
        {details}
      </Text>
      <View style={s.travel}>
        <View style={[s.inline, { flexShrink: 1 }]}>
          <Ionicons name="train-outline" size={12} color={muted} />
          <Text style={[s.walk, { flexShrink: 1 }]} numberOfLines={1}>
            {stationName}
          </Text>
          <Text style={s.walk}>{a.stationWalk(stop?.walkMin ?? p.walkMin)}</Text>
        </View>
      </View>
      {[p.trip, p.trip2].map(
        (trip, i) =>
          trip && (
            <View style={s.inline} key={i}>
              <Ionicons name={trip.rail ? 'subway-outline' : 'walk-outline'} size={13} color={green} />
              <Text numberOfLines={1} style={[s.trip, ui.flex]}>
                {(i ? pick(lang)('第二所 ', '2校目 ', '2nd: ') : '') + tripText(trip, lang)}
              </Text>
            </View>
          ),
      )}
    </>
  )
  const first =
    initial !== undefined ? (
      <Text style={s.meta} numberOfLines={1} adjustsFontSizeToFit>
        {a.initialSum + ' '}
        <Text style={s.total}>{yen(initial)}</Text>
        <Text style={s.walk}>{' ' + a.monthIncluded}</Text>
      </Text>
    ) : (
      <Text numberOfLines={1} style={s.meta}>
        {p.initialTotal === undefined ? t('askAgent') : t('partial') + ' ' + yen(p.initialTotal)}
      </Text>
    )
  const body = (children: ReactNode) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('cta') + ' · ' + p.title}
      onPress={() => open(p)}
      style={s.spec}
    >
      {children}
    </Pressable>
  )
  const photo = (style: ViewStyle) => (
    <View style={style}>
      <NativeGallery p={p} small={!pin} press={() => open(p)} />
      <SunTag p={p} corner short={!pin} />
    </View>
  )
  const belt = p.trip && <Belt trip={p.trip} />
  /** In the list there is room for each appearance to set the home out in its own way. */
  const listed =
    look === 'd' ? (
      <View style={{ flexDirection: 'row', gap: 14 }}>
        <View style={{ width: 66, alignItems: 'flex-end' }}>
          <Text style={s.minutes}>{p.trip?.minutes ?? stop?.walkMin ?? p.walkMin}</Text>
          <Text style={[s.walk, { textAlign: 'right' }]}>
            {p.trip
              ? pick(lang)('分到校', '分で学校', 'min to campus')
              : pick(lang)('分到站', '分で駅', 'min to station')}
          </Text>
        </View>
        <View style={[ui.flex, { gap: 4 }]}>
          <View style={ui.between}>
            {title}
            {tools}
          </View>
          {belt}
          {body(
            <>
              {price}
              {facts}
              {first}
            </>,
          )}
          {photo({ height: 128, overflow: 'hidden', marginTop: 6 })}
        </View>
      </View>
    ) : (
      <>
        {look === 'a' ? (
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            {photo({ flex: 1, aspectRatio: 1.24, overflow: 'hidden' })}
            <SunRoom orientation={p.orientation} plain style={{ width: '31%', aspectRatio: 1 }} />
          </View>
        ) : look === 'c' ? (
          <View
            style={{ borderRadius: 18, boxShadow: '5px 6px 0px --pop', marginRight: 6, marginBottom: 6 }}
          >
            {photo({
              aspectRatio: 1.5,
              borderRadius: 18,
              borderWidth: 3,
              borderColor: '--edge',
              overflow: 'hidden',
            })}
          </View>
        ) : (
          photo({ aspectRatio: 1.5, borderRadius: 20, overflow: 'hidden' })
        )}
        <View style={{ gap: 4 }}>
          <View style={ui.between}>
            {title}
            {tools}
          </View>
          {body(
            <>
              {price}
              {first}
              {facts}
              {belt}
            </>,
          )}
        </View>
      </>
    )
  return (
    <View style={s.card}>
      {pin ? (
        listed
      ) : (
        <View style={[s.content, narrow && { gap: 10 }]}>
          {photo({ ...s.image, ...(narrow && { width: '32%' }), ...frame[look] })}
          <View style={[ui.flex, s.info]}>
            <View style={ui.between}>
              {title}
              {tools}
            </View>
            {body(
              <>
                {facts}
                {belt}
                {price}
                {first}
              </>,
            )}
          </View>
        </View>
      )}
      <StatusPills p={p} />
      <View style={ui.between}>
        <View style={[s.inline, ui.flex, { gap: 5 }]}>
          <Ionicons
            name={
              initial === undefined
                ? 'help-circle-outline'
                : over
                  ? 'alert-circle-outline'
                  : 'checkmark-circle-outline'
            }
            size={17}
            color={statusColor}
          />
          <Text style={[s.status, { color: statusColor }]}>
            {initial === undefined ? (
              a.unknown
            ) : gap === undefined ? (
              a.anyInitial
            ) : (
              <>
                {over ? a.exceeded : a.remaining}{' '}
                <Text style={{ fontWeight: '700' }}>{yen(Math.abs(gap))}</Text>
              </>
            )}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={a.fees}
          onPress={showCosts}
          style={({ pressed }) => [s.feeButton, pressed && { opacity: 0.85 }]}
        >
          <Text style={{ color: 'white', fontSize: 13, fontWeight: '700' }}>{a.fees}</Text>
          <Ionicons name="chevron-forward" color="white" size={14} />
        </Pressable>
      </View>
      {pin && (
        <>
          <View style={ui.between}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={a.mapPin + ' · ' + p.title}
              onPress={pin}
              style={s.inline}
            >
              <Ionicons name="location-outline" size={16} color={green} />
              <Text style={s.link}>{a.mapPin}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: picked }}
              onPress={toggle}
              accessibilityLabel={(picked ? a.drop : a.add) + ' · ' + p.title}
              style={s.inline}
            >
              <Ionicons name={picked ? 'checkmark-circle' : 'add-circle-outline'} size={17} color={green} />
              <Text style={s.link}>{picked ? a.drop : a.add}</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  )
}

export function AtlasCosts({ p, close }: { p: Property; close: () => void }) {
  const { t } = useApp()
  const fees = useLoad('atlas-costs/' + p.id, (api) => api.costs(p.id))
  return (
    <Sheet title={t('fees')} close={close}>
      <Text style={ui.h3}>{p.title}</Text>
      <Text style={ui.note}>{t('readOnly')}</Text>
      {fees.data ? <Costs value={fees.data} /> : <Wait {...fees} />}
    </Sheet>
  )
}

const s = StyleSheet.create({
  card: { gap: 11 },
  content: { flexDirection: 'row', gap: 14, minHeight: 139 },
  image: {
    width: '38%',
    maxWidth: 200,
    borderRadius: 11,
    overflow: 'hidden',
    minHeight: 139,
    backgroundColor: '#f0eee8',
  },
  info: { paddingBottom: 8, gap: 3 },
  title: { fontSize: 16.5, color: navy, fontWeight: '700', lineHeight: 22 },
  spec: { flexGrow: 1, gap: 4, justifyContent: 'space-between' },
  meta: { fontSize: 12, color: muted, lineHeight: 17 },
  price: { fontFamily: 'number', color: navy, fontWeight: '900', fontSize: 22, lineHeight: 28 },
  minutes: { fontFamily: 'number', color: '--link', fontWeight: '900', fontSize: 40, lineHeight: 50 },
  total: { fontFamily: 'number', fontWeight: '900', color: navy, fontSize: 14 },
  inline: { flexDirection: 'row', gap: 2, alignItems: 'center' },
  travel: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 4, rowGap: 1 },
  walk: { color: muted, fontSize: 10.5, lineHeight: 15 },
  status: { fontSize: 12.5, flexShrink: 1, lineHeight: 18 },
  feeButton: {
    backgroundColor: green,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: 13,
    borderRadius: 9,
  },
  link: { fontWeight: '600', color: green, fontSize: 13, lineHeight: 34 },
  trip: { color: green, fontWeight: '700', fontSize: 12, lineHeight: 17 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: {
    fontSize: 11,
    lineHeight: 16,
    color: muted,
    backgroundColor: '#f1f5f4',
    borderRadius: 7,
    overflow: 'hidden',
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  good: { color: green, backgroundColor: '#e4f3ee' },
  ask: { color: '#8a5a12', backgroundColor: '#fbf1de' },
  old: { color: danger, backgroundColor: '#fbece8' },
})
