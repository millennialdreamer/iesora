import { useState } from 'react'
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import {
  comparisonText,
  compareDifferences,
  budgetGap,
  commute,
  knownInitial,
  localized,
  yen,
  type School,
  type Property,
} from '@iesora/shared'
import { Button, Ionicons, Sheet, ui, useApp, useLoad, Wait } from './base'
import { MAP } from './session'
import { NativeAtlasPhoto } from './NativeAtlasPhoto'
import { atlasLabels, danger, green, line, muted, navy } from './NativeAtlasTexts'

type Props = {
  ids: string[]
  school?: School
  ceiling?: number
  remove: (id: string) => void
  close: () => void
}
type ColumnProps = Omit<Props, 'ids'> & { id: string; p?: Property }

function Column({ id, p, ceiling, school, remove, close }: ColumnProps) {
  const { t, lang, open } = useApp()
  const a = atlasLabels(lang)
  const initial = p && knownInitial(p)
  const gap = p && budgetGap(p, ceiling)
  const cell = (label: string, value: string, color = navy) => (
    <View style={s.cell}>
      <Text style={s.label}>{label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[s.value, { color }]}>
        {value}
      </Text>
    </View>
  )
  return (
    <View style={s.column}>
      {p ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={p.title}
            onPress={() => {
              close()
              open(p)
            }}
          >
            <View style={s.photo}>
              <NativeAtlasPhoto p={p} />
            </View>
            <Text style={s.name} numberOfLines={1}>
              {p.title}
            </Text>
          </Pressable>
          {cell(a.monthly, yen(p.monthly), green)}
          {cell(t('rent'), yen(p.rent))}
          {cell(t('mgmtFee'), yen(p.mgmtFee))}
          {cell(a.initialSum, initial === undefined ? t('askAgent') : yen(initial), green)}
          {ceiling !== undefined &&
            cell(
              gap !== undefined && gap < 0 ? a.exceeded : a.remaining,
              gap === undefined ? '—' : yen(Math.abs(gap)),
              gap !== undefined && gap < 0 ? danger : green,
            )}
          {school && cell(t('commute'), a.campusWalk(commute(p, school).walkMin))}
          {cell(
            t('station'),
            (p.stations[0]?.station ? localized(p.stations[0].station, lang) : p.nearestStation) +
              ' · ' +
              p.walkMin +
              ' ' +
              a.min,
          )}
          {cell(t('layout'), p.layout + ' · ' + p.sizeSqm + ' m²')}
        </>
      ) : (
        <Text style={ui.muted}>{a.unavailable}</Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={a.drop + (p ? ' · ' + p.title : '')}
        onPress={() => remove(id)}
        style={s.remove}
      >
        <Ionicons name="remove-circle-outline" size={16} color={green} />
        <Text style={s.removeText}>{a.drop}</Text>
      </Pressable>
    </View>
  )
}

export function NativeAtlasCompare({ ids, school, ceiling, remove, close }: Props) {
  const { lang, toast } = useApp()
  const a = atlasLabels(lang)
  // The public listing endpoint includes fees without incrementing detail view counters.
  const inventory = useLoad('atlas-compare', (api) => api.properties())
  const rows = ids.map((id) => inventory.data?.find((p) => p.id === id))
  const [fallback, showLink] = useState<string>()
  const active = rows.filter((p): p is Property => !!p)
  const text = comparisonText(active, school, lang)
  const url =
    MAP.replace(/\/+$/, '') +
    '/compare?ids=' +
    ids.map(encodeURIComponent).join(',') +
    (school ? '&schoolId=' + encodeURIComponent(school.id) : '')
  const share = async (summary = false) => {
    const value = summary ? text : url
    try {
      if (Platform.OS === 'web') {
        await navigator.clipboard.writeText(value)
        toast(
          !summary
            ? a.copied
            : lang === 'zh'
              ? '已复制对比文字'
              : lang === 'ja'
                ? '比較メモをコピーしました'
                : 'Summary copied',
        )
      } else {
        await Share.share({ message: value })
      }
    } catch {
      showLink(value)
    }
  }
  return (
    <Sheet title={a.compare + ' ' + ids.length + '/3'} close={close}>
      <Text style={ui.muted}>{a.compareHint}</Text>
      {school && (
        <Text style={ui.label}>
          {localized(school, lang)} · {a.estimate}
        </Text>
      )}
      {compareDifferences(active, school, lang).map((v, i) => (
        <Text key={i} style={ui.note}>
          {v}
        </Text>
      ))}
      {inventory.data ? (
        <ScrollView horizontal contentContainerStyle={{ gap: 9 }} showsHorizontalScrollIndicator>
          {ids.map((id, index) => (
            <Column key={id} p={rows[index]} {...{ id, school, ceiling, remove, close }} />
          ))}
        </ScrollView>
      ) : (
        <Wait {...inventory} />
      )}
      <Button
        disabled={!rows.every(Boolean)}
        icon="share-outline"
        label={a.share}
        action={() => void share()}
      />
      <Button
        disabled={!rows.every(Boolean)}
        mode="soft"
        label={lang === 'zh' ? '分享对比文字' : lang === 'ja' ? '比較メモを共有' : 'Share summary'}
        action={() => void share(true)}
      />
      {fallback && (
        <View style={ui.tight}>
          <Text style={ui.muted}>
            {fallback === url
              ? a.copyByHand
              : lang === 'zh'
                ? '长按复制文字'
                : lang === 'ja'
                  ? '長押しでコピー'
                  : 'Select to copy'}
          </Text>
          <Text selectable style={ui.note}>
            {fallback}
          </Text>
        </View>
      )}
      {/^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|\[::1\])([:/]|$)/i.test(MAP) && (
        <Text style={ui.muted}>{a.localLink}</Text>
      )}
    </Sheet>
  )
}

const s = StyleSheet.create({
  column: { width: 158, borderWidth: 1, borderColor: line, padding: 9, borderRadius: 14 },
  photo: { height: 100, borderRadius: 8, overflow: 'hidden' },
  name: { fontWeight: '700', fontSize: 15, color: navy, lineHeight: 36 },
  cell: { minHeight: 50, paddingVertical: 6, borderTopWidth: 1, borderColor: line },
  label: { fontSize: 11, color: muted, lineHeight: 16 },
  value: { fontSize: 14, lineHeight: 21, fontWeight: '700' },
  remove: { minHeight: 41, flexDirection: 'row', gap: 4, alignItems: 'center' },
  removeText: { color: green, fontSize: 11.5 },
})
