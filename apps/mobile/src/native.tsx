import { createContext, useContext, type ComponentProps, type Ref } from 'react'
import * as RN from 'react-native'
import { SafeAreaView as Safe } from 'react-native-safe-area-context'
import Icons from '@expo/vector-icons/Ionicons'
import { nightTone, type Tone } from '@iesora/shared'

/** Drop-in replacements for the few components that carry colour. By day they change nothing. */
export const Dark = createContext(false)
export const useDark = () => useContext(Dark)
const named: Record<string, string> = { white: '#ffffff', black: '#000000' }
const kept = new Map<string, string>()
export function night(value: unknown, tone: Tone) {
  if (typeof value !== 'string') return value
  const hex = named[value] ?? value
  if (hex[0] !== '#') return value
  const key = tone + hex
  if (!kept.has(key)) kept.set(key, nightTone(hex, tone))
  return kept.get(key)
}
const toneOf = (k: string): Tone | undefined =>
  k === 'color'
    ? 'text'
    : k === 'backgroundColor'
      ? 'surface'
      : /^border.*Color$/.test(k)
        ? 'line'
        : undefined
function paint<T>(style: T): T {
  const flat = RN.StyleSheet.flatten(style as RN.StyleProp<RN.TextStyle>) as
    Record<string, unknown> | undefined
  if (!flat) return style
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(flat)) {
    const tone = toneOf(k)
    out[k] = tone ? night(v, tone) : v
  }
  return out as T
}
const useStyle = <T,>(style: T): T => (useDark() ? paint(style) : style)

export const View = (p: ComponentProps<typeof RN.View>) => <RN.View {...p} style={useStyle(p.style)} />
export const Text = (p: ComponentProps<typeof RN.Text>) => <RN.Text {...p} style={useStyle(p.style)} />
export const SafeAreaView = (p: ComponentProps<typeof Safe>) => <Safe {...p} style={useStyle(p.style)} />
export const AnimatedView = (p: ComponentProps<typeof RN.Animated.View>) => {
  const dark = useDark()
  // Animated values cannot be flattened, so only the plain part of the style is painted.
  const style = Array.isArray(p.style)
    ? p.style.map((x) => (dark && x && !('transform' in (x as object)) ? paint(x) : x))
    : p.style
  return <RN.Animated.View {...p} style={style} />
}
export const TextInput = (p: ComponentProps<typeof RN.TextInput>) => (
  <RN.TextInput {...p} keyboardAppearance={useDark() ? 'dark' : 'light'} style={useStyle(p.style)} />
)
export const ScrollView = (p: ComponentProps<typeof RN.ScrollView> & { ref?: Ref<RN.ScrollView> }) => (
  <RN.ScrollView
    {...p}
    style={useStyle(p.style)}
    contentContainerStyle={useStyle(p.contentContainerStyle)}
  />
)
export const Pressable = ({ style, ...p }: ComponentProps<typeof RN.Pressable>) => {
  const dark = useDark()
  return (
    <RN.Pressable
      {...p}
      style={!dark ? style : typeof style === 'function' ? (state) => paint(style(state)) : paint(style)}
    />
  )
}
export const Ionicons = (p: ComponentProps<typeof Icons>) => {
  const dark = useDark()
  return <Icons {...p} color={dark ? (night(p.color ?? '#000000', 'text') as string) : p.color} />
}
