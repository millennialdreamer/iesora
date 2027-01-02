import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type ComponentProps,
} from 'react'
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  StyleSheet,
  type TextInputProps,
  type ViewStyle,
} from 'react-native'
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  SafeAreaView,
  Ionicons,
  ActivityIndicator,
  useSkin,
} from './native'
import { SvgXml } from 'react-native-svg'
import {
  ApiError,
  roomArt,
  errorMessage,
  type Client,
  type Features,
  type Lang,
  type Session,
  type Translator,
  type User,
  type Property,
} from '@iesora/shared'
export type Tab = 'map' | 'home' | 'rentals' | 'schools' | 'messages' | 'manage' | 'me'
export type Route = { tab: Tab; sub?: string; id?: string; home?: Property; q?: string; query?: string }
export type MobileState = {
  api: Client
  t: Translator
  user: User | null
  lang: Lang
  features: Features
  notice: string
  route: Route
  navigate: (to: Route) => void
  open: (home: Pick<Property, 'id'>) => void
  favorites: Set<string>
  toggle: (p: Property) => void | boolean | Promise<boolean>
  login: () => void
  logged: (auth: Session) => Promise<void>
  signOut: () => void
  profile: (u: User) => void
  requireStudent: (adult?: boolean) => boolean
  toast: (msg: string) => void
  refresh: () => void
  revision: number
}
export const State = createContext<MobileState | null>(null)
export function useApp() {
  const state = useContext(State)
  if (!state) throw Error('No app state')
  return state
}
export function useLoad<T>(key: string, fn: (api: Client) => Promise<T>) {
  const { api, lang, revision, refresh } = useApp()
  const [state, set] = useState<{ api: Client; key: string; error?: string; value?: T }>()
  const load = useRef(fn)
  useEffect(() => {
    load.current = fn
  }, [fn])
  useEffect(() => {
    let here = true
    load.current(api).then(
      (value) => {
        if (here) set({ key, api, value })
      },
      (err) => {
        if (here) set({ key, api, error: errorMessage(err, lang) })
      },
    )
    return () => {
      here = false
    }
  }, [api, lang, revision, key])
  const current = state?.key === key && state.api === api ? state : undefined
  return { data: current?.value, error: current?.error, retry: refresh }
}
export function useWork() {
  const { lang, toast, refresh } = useApp()
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  async function run(work: () => Promise<void>) {
    if (lock.current) return
    setBusy(true)
    lock.current = true
    try {
      await work()
    } catch (e) {
      if (e instanceof ApiError && e.code === 'inquiryUpdated') refresh()
      toast(errorMessage(e, lang))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return { busy, run }
}
export const color = {
  ink: '#143441',
  muted: '#5f7677',
  orange: '#10685e',
  deep: '#0f5f55',
  teal: '#176555',
  line: '#dce5e2',
  paper: '#f3f7f6',
  sky: '#e2f1ed',
}
export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  body: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 34,
    gap: 19,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 790,
  },
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 9 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9 },
  stack: { gap: 14 },
  tight: { gap: 6 },
  h1: { fontFamily: 'display', fontSize: 29, fontWeight: '900', color: color.ink, lineHeight: 38 },
  h2: { fontFamily: 'display', fontSize: 21, fontWeight: '900', color: color.ink, lineHeight: 28 },
  h3: { fontSize: 17, lineHeight: 24, fontWeight: '600', color: color.ink },
  text: { fontSize: 15, lineHeight: 23, color: color.ink },
  muted: { fontSize: 13, lineHeight: 20, color: color.muted },
  price: { fontFamily: 'number', fontSize: 22, fontWeight: '900', color: color.ink },
  label: { fontSize: 14, color: color.ink, fontWeight: '600' },
  box: { '--form': 'box', gap: 14 } as ViewStyle,
  note: {
    fontSize: 14,
    lineHeight: 22,
    padding: 14,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: color.paper,
    color: color.ink,
  },
  line: { borderTopWidth: 1, borderColor: color.line, paddingTop: 14 },
  img: {
    width: '100%',
    aspectRatio: 1.4,
    overflow: 'hidden',
    backgroundColor: '#ece7e1',
    '--form': 'photo',
  } as ViewStyle,
  field: {
    borderWidth: 1,
    borderColor: '#c9d8d4',
    borderRadius: 11,
    backgroundColor: 'white',
    paddingHorizontal: 13,
    paddingVertical: 11,
    minHeight: 46,
    color: color.ink,
    fontSize: 16,
  },
  btn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 17,
    minHeight: 45,
    borderRadius: 12,
    backgroundColor: color.ink,
    flexDirection: 'row',
    gap: 7,
  },
  btnText: { fontWeight: '600', fontSize: 15, color: 'white' },
  chip: {
    borderWidth: 1,
    borderRadius: 20,
    borderColor: '#d5e3df',
    paddingHorizontal: 13,
    paddingVertical: 8,
    backgroundColor: 'white',
  },
  chipOn: { backgroundColor: '--sun', borderColor: '--sun-ink' },
  tag: {
    fontSize: 12,
    fontWeight: '500',
    paddingHorizontal: 8,
    paddingVertical: 5,
    overflow: 'hidden',
    borderRadius: 7,
    backgroundColor: '#e7f5ef',
    color: color.teal,
  },
  toast: {
    backgroundColor: color.ink,
    padding: 14,
    borderRadius: 14,
    overflow: 'hidden',
    color: 'white',
    lineHeight: 21,
    fontSize: 14,
  },
  modalHead: { paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1, borderColor: color.line },
  action: { fontSize: 15, color: '#10685e', fontWeight: '600' },
  grip: {
    width: 38,
    height: 4,
    borderRadius: 4,
    backgroundColor: '#d4dfdc',
    alignSelf: 'center',
    marginTop: 8,
  },
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderColor: color.line,
  },
})
/** Pills, printed blocks with a cast shadow, or plain rectangles. */
const shape = {
  a: null,
  b: { borderRadius: 99 },
  c: { borderRadius: 99, borderWidth: 2.5, borderColor: '--edge', boxShadow: '3px 3px 0px --edge' },
  d: null,
} as const
type Icon = ComponentProps<typeof Ionicons>['name']
export function Button({
  label,
  action,
  mode: kind = 'solid',
  disabled = false,
  icon,
  wide = false,
}: {
  label: string
  action: () => void
  mode?: 'solid' | 'accent' | 'soft' | 'link' | 'bar' | 'bar-link'
  disabled?: boolean
  icon?: Icon
  wide?: boolean
}) {
  const { look } = useSkin()
  const mode = kind === 'bar-link' ? 'link' : kind
  const fg =
    kind === 'bar-link'
      ? '--bar-ink'
      : mode === 'bar' && look === 'a'
        ? '--panel'
        : mode === 'soft'
          ? color.ink
          : mode === 'link'
            ? '#10685e'
            : 'white'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={action}
      style={({ pressed }) => [
        ui.btn,
        wide && ui.flex,
        {
          opacity: disabled ? 0.47 : pressed ? 0.78 : 1,
          backgroundColor:
            mode === 'solid'
              ? color.ink
              : mode === 'accent'
                ? color.orange
                : mode === 'bar'
                  ? { a: '--ink', b: '--brand', c: 'rgba(255,255,255,0.2)', d: '--brand' }[look]
                  : mode === 'soft'
                    ? look === 'b'
                      ? '--tint'
                      : '#e9f2ef'
                    : 'transparent',
        },
        mode === 'bar' && { minHeight: 38, borderRadius: look === 'b' || look === 'c' ? 99 : 0 },
        mode !== 'link' && mode !== 'bar' && shape[look],
        mode !== 'link' &&
          mode !== 'bar' &&
          look === 'c' &&
          pressed && { boxShadow: 'none', opacity: 1, top: 3, left: 3 },
        mode === 'link' && { minHeight: 34, paddingHorizontal: 0, justifyContent: 'flex-start' },
      ]}
    >
      {icon && icon !== 'arrow-forward' && <Ionicons name={icon} size={18} color={fg} />}
      <Text style={[ui.btnText, { color: fg, flexShrink: 1 }]}>{label}</Text>
      {icon === 'arrow-forward' && <Ionicons name={icon} size={18} color={fg} />}
    </Pressable>
  )
}
export function Chip({
  label,
  selected = false,
  action,
  disabled = false,
  note,
}: {
  label: string
  note?: string
  selected?: boolean
  action: () => void
  disabled?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={note ? label : undefined}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={action}
      style={[ui.chip, selected && ui.chipOn, disabled && { opacity: 0.38 }]}
    >
      <Text
        style={[ui.label, { fontWeight: selected ? '700' : '500' }, selected && { color: '--sun-ink' }]}
      >
        {label}
        {!!note && (
          <Text style={[ui.muted, { fontWeight: '400' }, selected && { color: '--sun-ink' }]}>
            {'  ' + note}
          </Text>
        )}
      </Text>
    </Pressable>
  )
}
export function Field({ label, ...props }: { label: string } & TextInputProps) {
  return (
    <View style={ui.tight}>
      <Text style={ui.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        placeholderTextColor="#80929f"
        {...props}
        style={[ui.field, props.multiline && { minHeight: 100, textAlignVertical: 'top' }, props.style]}
      />
    </View>
  )
}
export function Wait({ error, retry }: { error?: string; retry: () => void }) {
  const { t } = useApp()
  return (
    <View style={ui.stack}>
      {error ? (
        <>
          <Text style={ui.muted}>{error}</Text>
          <Button label={t('retry')} action={retry} />
        </>
      ) : (
        <ActivityIndicator size="small" color={color.ink} />
      )}
    </View>
  )
}
export function Sheet({
  title,
  close,
  children,
  foot,
  page,
}: {
  page?: string
  title: string
  close: () => void
  children: ReactNode
  /** The main button stays at the bottom, where a thumb reaches it. */
  foot?: ReactNode
}) {
  const { t, notice } = useApp()
  const end = useRef(close)
  useEffect(() => {
    end.current = close
  }, [close])
  // iOS sheets already close when pulled down; elsewhere the header does it.
  const pull = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, { dx, dy }) =>
          Platform.OS !== 'ios' && dy > 8 && dy > Math.abs(dx),
        onPanResponderRelease: (_, { dy }) => {
          if (dy > 60) end.current()
        },
      }),
    [],
  )
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <SafeAreaView style={ui.screen}>
        <View {...pull.panHandlers}>
          <View style={ui.grip} />
          <View style={[ui.between, ui.modalHead]}>
            <Text style={[ui.h2, ui.flex]}>{title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('close')}
              onPress={close}
              hitSlop={9}
            >
              <Ionicons name="close" size={25} color={color.ink} />
            </Pressable>
          </View>
        </View>
        <KeyboardAvoidingView style={ui.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView key={page} keyboardShouldPersistTaps="handled" contentContainerStyle={ui.body}>
            {children}
          </ScrollView>
          {foot && <View style={ui.foot}>{foot}</View>}
          {!!notice && (
            <Text accessibilityLiveRegion="polite" style={[ui.toast, { margin: 15 }]}>
              {notice}
            </Text>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  )
}
const scenes = new Map<number, string>()
export function Art({ id }: { id: number }) {
  if (!scenes.has(id)) scenes.set(id, roomArt(id))
  const xml = scenes.get(id)!
  if (Platform.OS === 'web')
    return (
      <Image
        style={{ width: '100%', height: '100%' }}
        resizeMode="cover"
        source={{ uri: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml) }}
      />
    )
  return <SvgXml xml={xml} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" />
}
export function Pair({
  label,
  value,
  bold = false,
  strong = false,
}: {
  label: string
  value: string
  bold?: boolean
  strong?: boolean
}) {
  return (
    <View style={ui.between}>
      <Text style={[bold ? ui.h3 : strong ? ui.label : ui.muted, { flexShrink: 1 }]}>{label}</Text>
      <Text
        style={[
          bold ? ui.h3 : ui.text,
          bold && { color: color.deep },
          { flexShrink: 1, textAlign: 'right' },
        ]}
      >
        {value}
      </Text>
    </View>
  )
}
export { Ionicons }
