import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { budgetGap, featureText, knownInitial, localized, yen, type Property } from '@iesora/shared'
import { Ionicons, Sheet, ui, useApp, useLoad, Wait } from './base'
import { SaveHome, Tags } from './Browse'
import { Costs } from './Detail'
import { NativeAtlasPhoto } from './NativeAtlasPhoto'
import { atlasLabels, danger, green, muted, navy } from './NativeAtlasTexts'

type Props = {
  p: Property
  ceiling?: number
  stationId?: string
  picked: boolean
  showCosts: () => void
  toggle: () => void
  pin?: () => void
}

export function NativeAtlasCard({ p, stationId, ceiling, picked, toggle, showCosts, pin }: Props) {
  const { t, lang, open } = useApp()
  const { width, height } = useWindowDimensions()
  const narrow = width < 370 || (!pin && width > height && width < 885)
  const a = atlasLabels(lang)
  const initial = knownInitial(p)
  const gap = budgetGap(p, ceiling)
  const over = gap !== undefined && gap < 0
  const statusColor = initial === undefined ? muted : over ? danger : green
  const stop = p.stations.find((s) => s.stationId === stationId) ?? p.stations[0]
  const station = stop?.station
  const name = station ? localized(station, lang) : p.nearestStation
  const stationName = lang === 'zh' && !name.endsWith('站') ? name + '站' : name
  const details = [
    p.layout,
    p.sizeSqm + ' m²',
    p.floor + (lang === 'zh' ? ' 楼' : t('floorUnit')),
    p.orientation && featureText(p.orientation, lang),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <View style={s.card}>
      <View style={[s.content, narrow && { gap: 10 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={p.title}
          onPress={() => open(p)}
          style={[s.image, narrow && { width: '32%' }]}
        >
          <NativeAtlasPhoto p={p} />
        </Pressable>
        <View style={[ui.flex, s.info]}>
          <View style={ui.between}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('details') + ' · ' + p.title}
              onPress={() => open(p)}
              style={ui.flex}
            >
              <Text numberOfLines={1} style={s.title}>
                {p.title}
              </Text>
            </Pressable>
            <SaveHome p={p} inline />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('cta') + ' · ' + p.title}
            onPress={() => open(p)}
            style={s.spec}
          >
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
              {p.commute && (
                <View style={s.inline}>
                  <Ionicons name="walk-outline" size={13} color={green} />
                  <Text style={[s.walk, { color: green, fontWeight: '700' }]}>
                    {a.campusWalk(p.commute.walkMin)}
                  </Text>
                </View>
              )}
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit style={s.meta}>
              <Text style={[s.price, narrow && { fontSize: 19 }]}>{yen(p.monthly)}</Text>
              {' / ' + t('month') + '  '}
              <Text style={s.walk}>{t('includeFee')}</Text>
            </Text>
            {initial !== undefined ? (
              <Text style={s.meta} numberOfLines={1} adjustsFontSizeToFit>
                {a.initialSum + ' '}
                <Text style={s.total}>{yen(initial)}</Text>
                <Text style={s.walk}>{' ' + a.monthIncluded}</Text>
              </Text>
            ) : (
              <Text numberOfLines={1} style={s.meta}>
                {p.initialTotal === undefined ? t('askAgent') : t('partial') + ' ' + yen(p.initialTotal)}
              </Text>
            )}
          </Pressable>
        </View>
      </View>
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
          {p.tags.length > 0 && <Tags p={p} />}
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
  card: { gap: 14 },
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
  price: { color: navy, fontWeight: '800', fontSize: 22, letterSpacing: -0.5, lineHeight: 28 },
  total: { fontWeight: '700', color: navy, fontSize: 14 },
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
})
