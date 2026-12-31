import { useState } from 'react'
import { Platform, Share, StyleSheet } from 'react-native'
import { Pressable, ScrollView, Text, View } from './native'
import {
  comparisonText,
  compareDifferences,
  compareRows,
  compareVerdict,
  localized,
  matchHomes,
  pick,
  type CompareRow,
  type School,
  type Property,
} from '@iesora/shared'
import { Button, Chip, Ionicons, Sheet, ui, useApp, useLoad, Wait } from './base'
import { MAP } from './session'
import { NativeAtlasPhoto } from './NativeAtlasPhoto'
import { atlasLabels, green, line, muted, navy } from './NativeAtlasTexts'

type Props = {
  ids: string[]
  school?: School
  remove: (id: string) => void
  close: () => void
}
type ColumnProps = Pick<Props, 'remove' | 'close'> & {
  id: string
  p?: Property
  rows: CompareRow[]
  at: number
}

function Column({ id, p, rows, at, remove, close }: ColumnProps) {
  const { lang, open } = useApp()
  const a = atlasLabels(lang)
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
          {rows.map((r) => {
            const best = r.best.includes(at)
            return (
              <View style={[s.cell, best && s.best]} key={r.key}>
                <Text style={s.label} numberOfLines={1}>
                  {r.label}
                </Text>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={[s.value, { color: best ? green : navy }]}
                >
                  {r.values[at]}
                  {best && <Text style={s.label}>{'  ' + pick(lang)('最好', '最良', 'Best')}</Text>}
                </Text>
              </View>
            )
          })}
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

export function NativeAtlasCompare({ ids, school, remove, close }: Props) {
  const { lang, toast } = useApp()
  const a = atlasLabels(lang)
  // The public listing endpoint includes fees without incrementing detail view counters.
  const inventory = useLoad('atlas-compare', (api) => api.properties())
  const [all, showAll] = useState(false)
  // Commute times come from the same calculation as the search page.
  const timed = matchHomes(inventory.data ?? [], { schools: school ? [school] : [], mode: 'all' })
  const rows = ids.map((id) => timed.find((p) => p.id === id))
  const [fallback, showLink] = useState<string>()
  const active = rows.filter((p): p is Property => !!p)
  const table = compareRows(active, lang)
  const same = active.length > 1 ? table.filter((r) => r.same).length : 0
  const shown = table.filter((r) => all || !same || !r.same)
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
      {active.length > 1 && (
        <Text style={[ui.note, { fontWeight: '700' }]}>{compareVerdict(active, table, lang)}</Text>
      )}
      {same > 0 && (
        <Chip
          label={pick(lang)(
            '也显示相同的 ' + same + ' 项',
            '同じ' + same + '項目も表示',
            'Also show ' + same + ' identical rows',
          )}
          selected={all}
          action={() => showAll(!all)}
        />
      )}
      {compareDifferences(active, school, lang).map((v, i) => (
        <Text key={i} style={ui.note}>
          {v}
        </Text>
      ))}
      {inventory.data ? (
        <ScrollView horizontal contentContainerStyle={{ gap: 9 }} showsHorizontalScrollIndicator>
          {ids.map((id, index) => (
            <Column
              key={id}
              p={rows[index]}
              at={rows[index] ? active.indexOf(rows[index]) : 0}
              rows={shown}
              {...{ id, remove, close }}
            />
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
  best: { backgroundColor: '#eef7f4' },
  label: { fontSize: 11, color: muted, lineHeight: 16 },
  value: { fontSize: 14, lineHeight: 21, fontWeight: '700' },
  remove: { minHeight: 41, flexDirection: 'row', gap: 4, alignItems: 'center' },
  removeText: { color: green, fontSize: 11.5 },
})
