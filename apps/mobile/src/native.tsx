import { createContext, useContext, type ComponentProps, type Ref } from 'react'
import * as RN from 'react-native'
import { SafeAreaView as Safe } from 'react-native-safe-area-context'
import Icons from '@expo/vector-icons/Ionicons'
import { palettes, toneName, type InkName, type Lang, type Look, type Tone } from '@iesora/shared'

/**
 * Drop-in replacements for the components that carry colour. Screens are written in plain colours; here each one
 * becomes a colour of the chosen appearance, by what it paints. A style may also name one directly, such as '--sun',
 * and ask for the 'display' or 'number' typeface. Colours written as rgb() are left alone, for text over photos.
 */
export type Skin = {
  look: Look
  dark: boolean
  lang: Lang
  /** Our own typefaces are ready. */
  fonts: boolean
  ink: Record<InkName | 'bar-ink' | 'bar-muted' | 'bar-on', string>
}
export function makeSkin(look: Look, dark: boolean, lang: Lang, fonts: boolean): Skin {
  const base = palettes[look][dark ? 1 : 0]
  // The top and bottom bars of these two are coloured by day as well.
  const strong = look === 'd' || (look === 'c' && !dark)
  return {
    look,
    dark,
    lang,
    fonts,
    ink: {
      ...base,
      'bar-ink': strong ? '#f8f7f1' : base.ink,
      'bar-muted': strong ? (look === 'c' ? '#d3e0ff' : '#a2a9b3') : base.muted,
      'bar-on': look === 'd' || look === 'c' ? (strong && look === 'c' ? '#ffffff' : base.sun) : base.link,
    },
  }
}
export const SkinContext = createContext<Skin>(makeSkin('b', false, 'zh', false))
export const useSkin = () => useContext(SkinContext)
export const useDark = () => useSkin().dark

const named: Record<string, string> = { white: '#ffffff', black: '#000000' }
const kept = new Map<string, { name: InkName; alpha: number }>()
export function ink(value: unknown, tone: Tone, skin: Skin) {
  if (typeof value !== 'string') return value
  if (value.startsWith('--')) return skin.ink[value.slice(2) as InkName] ?? value
  const hex = named[value] ?? value
  if (hex[0] !== '#') return value
  const key = tone + hex
  let found = kept.get(key)
  if (!found) kept.set(key, (found = toneName(hex, tone)))
  const plain = skin.ink[found.name]
  if (found.alpha > 0.985 || plain.length > 7) return plain
  return (
    plain +
    Math.round(found.alpha * 255)
      .toString(16)
      .padStart(2, '0')
  )
}
const toneOf = (k: string): Tone | undefined =>
  k === 'color'
    ? 'text'
    : k === 'backgroundColor'
      ? 'surface'
      : /^border.*Color$/.test(k)
        ? 'line'
        : undefined
const narrow = RN.Platform.select({
  ios: 'DIN Condensed',
  android: 'sans-serif-condensed',
  default: "'DIN Condensed', 'Avenir Next Condensed', 'Roboto Condensed', 'Arial Narrow', sans-serif",
})
const own = (name: string) => (RN.Platform.OS === 'web' ? name + ", 'Hiragino Sans', sans-serif" : name)
/** Our cut typefaces hold Chinese and Latin. Japanese uses the ones every phone has. */
function face(kind: string, skin: Skin): RN.TextStyle {
  const { look, lang, fonts } = skin
  if (kind === 'number' && (look === 'a' || look === 'd')) return { fontFamily: narrow, fontWeight: '700' }
  if (look === 'a' && kind === 'display') {
    if (lang === 'ja' || !fonts)
      return {
        fontFamily: RN.Platform.select({
          ios: 'Hiragino Mincho ProN',
          android: 'serif',
          default: "'Hiragino Mincho ProN', 'Yu Mincho', serif",
        }),
        fontWeight: '700',
      }
    return { fontFamily: own('IesoraSerif'), fontWeight: 'normal' }
  }
  if (lang === 'ja' || !fonts) return { fontFamily: undefined, fontWeight: '900' }
  return { fontFamily: own('IesoraBlack'), fontWeight: 'normal' }
}
/** Square corners for the magazine and the timetable; circles stay circles. */
function corner(r: number, style: Record<string, unknown>, { look }: Skin) {
  if (look === 'b' || look === 'c' || r >= 99) return r
  const { width: w, height: h } = style
  if (typeof h === 'number' && r >= h / 2 && (typeof w !== 'number' || w === h || h < 6)) return r
  return look === 'a' ? 0 : Math.min(r, 2)
}
export function paint<T>(style: T, skin: Skin): T {
  const flat = RN.StyleSheet.flatten(style as RN.StyleProp<RN.TextStyle>) as
    Record<string, unknown> | undefined
  if (!flat) return style
  const out: Record<string, unknown> = {}
  if ('--form' in flat) {
    const { '--form': form, ...rest } = flat
    // The appearance decides the outline, and the caller's own values still win over it.
    return paint({ ...forms[form as 'box' | 'photo'][skin.look], ...rest } as T, skin)
  }
  for (const [k, v] of Object.entries(flat)) {
    const tone = toneOf(k)
    out[k] = tone
      ? ink(v, tone, skin)
      : /^border.*Radius$/.test(k) && typeof v === 'number'
        ? corner(v, flat, skin)
        : k === 'boxShadow' && typeof v === 'string'
          ? v.replace(/--([\w-]+)/g, (_, n: string) => skin.ink[n as InkName])
          : v
  }
  const kind = flat.fontFamily
  if (kind === 'display' || kind === 'number') {
    Object.assign(out, face(kind, skin))
    // The narrow figures are small for their size.
    if (out.fontFamily === narrow && typeof flat.fontSize === 'number') {
      out.fontSize = Math.round(flat.fontSize * 1.22)
      if (typeof flat.lineHeight === 'number') out.lineHeight = Math.round(flat.lineHeight * 1.12)
      out.letterSpacing = 0
    }
  }
  return out as T
}
/** Panels and photos: a rule above, a soft card, a printed block, or a plain frame. */
const forms: Record<'box' | 'photo', Record<Look, RN.ViewStyle>> = {
  box: {
    a: { borderTopWidth: 3, borderColor: '--ink', paddingVertical: 16 },
    b: { borderRadius: 22, backgroundColor: '--paper', padding: 18 },
    c: { borderRadius: 18, borderWidth: 2.5, borderColor: '--edge', padding: 16 },
    d: { borderWidth: 2, borderColor: '--line-strong', padding: 16 },
  },
  photo: {
    a: {},
    b: { borderRadius: 18 },
    c: { borderRadius: 18, borderWidth: 3, borderColor: '--edge' },
    d: {},
  },
}
const useStyle = <T,>(style: T): T => paint(style, useSkin())

export const View = (p: ComponentProps<typeof RN.View>) => <RN.View {...p} style={useStyle(p.style)} />
export const Text = (p: ComponentProps<typeof RN.Text>) => <RN.Text {...p} style={useStyle(p.style)} />
export const SafeAreaView = (p: ComponentProps<typeof Safe>) => <Safe {...p} style={useStyle(p.style)} />
export const AnimatedView = (p: ComponentProps<typeof RN.Animated.View>) => {
  const skin = useSkin()
  // Animated values cannot be flattened, so only the plain part of the style is painted.
  const style = Array.isArray(p.style)
    ? p.style.map((x) => (x && !('transform' in (x as object)) ? paint(x, skin) : x))
    : p.style
  return <RN.Animated.View {...p} style={style} />
}
export const TextInput = (p: ComponentProps<typeof RN.TextInput>) => {
  const skin = useSkin()
  return (
    <RN.TextInput
      {...p}
      placeholderTextColor={skin.ink.muted}
      selectionColor={skin.ink.brand}
      keyboardAppearance={skin.dark ? 'dark' : 'light'}
      style={paint(p.style, skin)}
    />
  )
}
export const ScrollView = (p: ComponentProps<typeof RN.ScrollView> & { ref?: Ref<RN.ScrollView> }) => (
  <RN.ScrollView
    {...p}
    style={useStyle(p.style)}
    contentContainerStyle={useStyle(p.contentContainerStyle)}
  />
)
export const Pressable = ({ style, ...p }: ComponentProps<typeof RN.Pressable>) => {
  const skin = useSkin()
  return (
    <RN.Pressable
      {...p}
      style={typeof style === 'function' ? (state) => paint(style(state), skin) : paint(style, skin)}
    />
  )
}
export const Switch = (p: ComponentProps<typeof RN.Switch>) => {
  const { ink: c } = useSkin()
  return <RN.Switch trackColor={{ true: c.brand, false: c['line-strong'] }} {...p} />
}
export const ActivityIndicator = (p: ComponentProps<typeof RN.ActivityIndicator>) => (
  <RN.ActivityIndicator {...p} color={useSkin().ink.brand} />
)
export const Ionicons = (p: ComponentProps<typeof Icons>) => {
  const skin = useSkin()
  return <Icons {...p} color={ink(p.color ?? '#000000', 'text', skin) as string} />
}
