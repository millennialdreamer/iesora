import { useState } from 'react'
import { Image, Platform, type StyleProp, type TextStyle, type ViewStyle } from 'react-native'
import { SvgXml } from 'react-native-svg'
import { lookName, looks, palettes, pick, type Lang, type Look } from '@iesora/shared'
import { Pressable, Text, View, useSkin } from '../native'
import { Chip, Ionicons, Sheet, ui, useApp } from '../base'
import { saveDevice, useDevice } from '../device'

/** A picture drawn in code, in the colours of the moment. */
export function Drawing({ xml, style }: { xml: string; style?: ViewStyle }) {
  return (
    <View style={style} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
      {Platform.OS === 'web' ? (
        <Image
          style={{ width: '100%', height: '100%' }}
          resizeMode="contain"
          source={{ uri: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml) }}
        />
      ) : (
        <SvgXml xml={xml} width="100%" height="100%" />
      )}
    </View>
  )
}
export function blend(a: string, b: string, k: number) {
  const part = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16)
  return (
    '#' +
    [0, 1, 2]
      .map((i) =>
        Math.round(part(a, i) * k + part(b, i) * (1 - k))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
/** A word in a sentence that opens a short list. */
export function Choice<T extends string | number>({
  label,
  value,
  options,
  set,
  style,
  box,
}: {
  label: string
  value: T
  options: readonly (readonly [T, string])[]
  set: (v: T) => void
  style?: StyleProp<TextStyle>
  box?: StyleProp<ViewStyle>
}) {
  const [open, show] = useState(false)
  const now = options.find(([v]) => v === value)?.[1] ?? ''
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label + ' · ' + now}
        hitSlop={6}
        onPress={() => show(true)}
        style={[{ flexShrink: 1 }, box]}
      >
        <Text numberOfLines={1} style={style}>
          {now}
        </Text>
      </Pressable>
      {open && (
        <Sheet title={label} close={() => show(false)}>
          <View style={ui.row}>
            {options.map(([v, name]) => (
              <Chip
                key={v}
                label={name}
                selected={v === value}
                action={() => {
                  set(v)
                  show(false)
                }}
              />
            ))}
          </View>
        </Sheet>
      )}
    </>
  )
}
export function Calendar({
  value,
  min,
  max,
  set,
}: {
  value: string
  min: string
  max?: string
  set: (v: string) => void
}) {
  const { lang } = useApp()
  const l = pick(lang)
  const [month, turn] = useState(value.slice(0, 7))
  const [y, m] = month.split('-').map(Number) as [number, number]
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const step = (d: number) => turn(new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7))
  const title = l(
    y + ' 年 ' + m + ' 月',
    y + '年' + m + '月',
    new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }),
  )
  const cell: ViewStyle = { width: '14.28%', height: 42, alignItems: 'center', justifyContent: 'center' }
  const arrow = (d: number, off: boolean, name: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      disabled={off}
      onPress={() => step(d)}
      style={{
        width: 44,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: off ? 0.25 : 1,
      }}
    >
      <Ionicons name={d < 0 ? 'chevron-back' : 'chevron-forward'} size={19} color="--ink" />
    </Pressable>
  )
  return (
    <View style={[ui.box, { gap: 4 }]}>
      <View style={ui.between}>
        <Text style={[ui.price, ui.flex, { fontSize: 18 }]}>{title}</Text>
        {arrow(-1, month <= min.slice(0, 7), l('上个月', '前の月', 'Previous month'))}
        {arrow(1, !!max && month >= max.slice(0, 7), l('下个月', '次の月', 'Next month'))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {[...l('一二三四五六日', '月火水木金土日', 'MTWTFSS')].map((n, i) => (
          <View key={i} style={[cell, { height: 28 }]}>
            <Text style={ui.muted}>{n}</Text>
          </View>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <View key={'x' + i} style={cell} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const day = month + '-' + String(i + 1).padStart(2, '0'),
            on = day === value,
            off = day < min || (!!max && day > max)
          return (
            <View key={day} style={cell}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={day}
                accessibilityState={{ selected: on, disabled: off }}
                disabled={off}
                onPress={() => set(day)}
                style={[
                  {
                    width: 40,
                    height: 40,
                    borderRadius: 13,
                    alignItems: 'center',
                    justifyContent: 'center',
                  },
                  on && { backgroundColor: '--sun' },
                ]}
              >
                <Text
                  style={[
                    ui.text,
                    { fontWeight: '700' },
                    off && { opacity: 0.28 },
                    on && { color: '--sun-ink' },
                  ]}
                >
                  {i + 1}
                </Text>
              </Pressable>
            </View>
          )
        })}
      </View>
    </View>
  )
}
/** An empty page still has a window in it. */
export function EmptyArt() {
  const { ink: c } = useSkin()
  const frame = 'M26 104V50a34 36 0 0 1 68 0v54Z'
  return (
    <Drawing
      style={{ width: 132, height: 132, alignSelf: 'center' }}
      xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><path d="${frame}" fill="${c.tint}"/><circle cx="74" cy="48" r="11" fill="${c.sun}"/><path d="${frame}M60 14v90M26 62h68M16 105h88" fill="none" stroke="${c.ink}" stroke-width="3.5"/></svg>`}
    />
  )
}
function Sample({ look, on, lang }: { look: Look; on: boolean; lang: Lang }) {
  const { dark } = useSkin()
  const c = palettes[look][dark ? 1 : 0]
  // Each card shows its own look, so these colours are given as they are.
  const rgb = (hex: string) =>
    'rgb(' + [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',') + ')'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={lookName(look, lang)}
      accessibilityState={{ selected: on }}
      onPress={() => saveDevice({ look })}
      style={{ width: '48%', gap: 7 }}
    >
      <View
        style={{
          height: 104,
          borderRadius: 14,
          overflow: 'hidden',
          borderWidth: on ? 4 : 1,
          borderColor: on ? '--sun' : '--line-strong',
          backgroundColor: rgb(c.panel),
        }}
      >
        <View
          style={{ height: 22, backgroundColor: rgb(look === 'c' || look === 'd' ? c.bar : c.paper) }}
        />
        <View style={[ui.flex, ui.between, { paddingHorizontal: 12 }]}>
          <Text
            style={{
              fontSize: 34,
              fontWeight: '900',
              fontStyle: look === 'c' ? 'italic' : 'normal',
              color: rgb(c.ink),
              ...(look === 'a' && {
                fontFamily: Platform.select({
                  ios: 'Hiragino Mincho ProN',
                  android: 'serif',
                  default: "'Songti SC', 'Hiragino Mincho ProN', serif",
                }),
              }),
            }}
          >
            {pick(lang)('晴', '晴', 'Aa')}
          </Text>
          <View style={{ gap: 6, alignItems: 'flex-end' }}>
            <View
              style={{
                width: 34,
                height: 14,
                borderTopLeftRadius: look === 'c' ? 99 : 0,
                borderTopRightRadius: look === 'c' ? 99 : 0,
                backgroundColor: rgb(c.sun),
              }}
            />
            <View style={{ width: 52, height: 14, backgroundColor: rgb(c.brand) }} />
          </View>
        </View>
      </View>
      <Text style={[ui.label, { textAlign: 'center' }]}>{lookName(look, lang)}</Text>
    </Pressable>
  )
}
/** The four appearances, and day or night. */
export function Looks() {
  const { lang } = useApp()
  const { theme } = useDevice()
  const { look } = useSkin()
  const l = pick(lang)
  return (
    <View style={ui.stack}>
      <View style={[ui.row, { justifyContent: 'space-between', rowGap: 16 }]}>
        {looks.map((x) => (
          <Sample key={x} look={x} on={x === look} lang={lang} />
        ))}
      </View>
      <View style={ui.row}>
        {(
          [
            [undefined, l('跟随手机', '端末に合わせる', 'Match phone')],
            ['light', l('白天', 'ライト', 'Light')],
            ['dark', l('夜间', 'ダーク', 'Dark')],
          ] as const
        ).map(([v, name]) => (
          <Chip key={name} label={name} selected={theme === v} action={() => saveDevice({ theme: v })} />
        ))}
      </View>
    </View>
  )
}
