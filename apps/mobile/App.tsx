import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import {
  AppState,
  BackHandler,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  useColorScheme,
} from 'react-native'
import {
  Pressable,
  Text,
  View,
  ScrollView,
  SafeAreaView,
  SkinContext,
  makeSkin,
  ActivityIndicator,
} from './src/native'
import { useFonts } from 'expo-font'
import black from './assets/fonts/sans-black.ttf'
import serif from './assets/fonts/serif-bold.ttf'
import { readDevice, saveDevice, useDevice } from './src/device'
import { Looks } from './src/looks/parts'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import {
  createApi,
  translator,
  errorMessage,
  languages,
  looks,
  pick,
  type Look,
  type User,
  type Session,
  type Features,
  type Property,
  type Lang,
} from '@iesora/shared'
import { API, internal, readToken, storeToken } from './src/session'
import {
  State,
  useApp,
  useLoad,
  ui,
  Ionicons,
  Sheet,
  Chip,
  Button,
  type Route,
  type MobileState,
} from './src/base'
import { Discovery, type MapMemory } from './src/Discovery'
import { Dashboard } from './src/Dashboard'
import { Home, Schools } from './src/Browse'
import { NativeAtlas, AtlasTabs, type AtlasView } from './src/NativeAtlas'
import { schoolSearch } from './src/NativeAtlasFilters'
import { Login, Profile } from './src/Auth'
import { Detail, ShareHome } from './src/Detail'
import { Messages } from './src/Messages'
import { Account, Workspace } from './src/Records'

const isLook = (x: unknown): x is Look => looks.includes(x as Look)
// The browser preview accepts ?look=c, like the website.
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  const asked = new URLSearchParams(window.location.search).get('look')
  if (isLook(asked) && readDevice().look !== asked) saveDevice({ look: asked })
}
export default function App() {
  if (internal) {
    const { Pairing } = require('./src/Pairing') as typeof import('./src/Pairing')
    return (
      <SafeAreaProvider>
        <Pairing>{(disconnect) => <Root disconnect={disconnect} />}</Pairing>
      </SafeAreaProvider>
    )
  }
  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  )
}
function Root({ disconnect }: { disconnect?: () => void }) {
  const [route, navigate] = useState<Route>(() => {
    if (
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('tab') === 'rentals'
    )
      return { tab: 'rentals' }
    if (
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('tab') === 'map'
    )
      return { tab: 'map' }
    return { tab: 'home' }
  })
  const { theme, look: chosen } = useDevice()
  const look = isLook(chosen) ? chosen : 'b'
  const [fonts] = useFonts({ IesoraBlack: black, IesoraSerif: serif })
  const system = useColorScheme()
  const dark = (theme ?? system) === 'dark'
  const [rentalSearch, setRentalSearch] = useState<string>()
  const [atlasView, setAtlasView] = useState<AtlasView>('map')
  const [compare, setCompare] = useState<string[]>([])
  const mapMemory = useRef<MapMemory>({})
  const [unread, setUnread] = useState(0)
  const [selected, focus] = useState<string>()
  const [auth, showLogin] = useState(false)
  const [locale, showLang] = useState(false)
  const [dressing, showLooks] = useState(false)
  const [lang, choose] = useState<Lang>(() => readDevice().language ?? 'zh')
  const skin = useMemo(() => makeSkin(look, dark, lang, fonts), [look, dark, lang, fonts])
  const [notice, message] = useState('')
  const [token, setToken] = useState<string | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false)
  const [revision, tick] = useState(0)
  const [features, setFeatures] = useState<Features>({
    community: false,
    stays: false,
    cashback: false,
    payment: false,
  })
  const [favorites, setFavorites] = useState(new Set<string>())
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const toast = useCallback((msg: string) => {
    clearTimeout(timer.current)
    message(msg)
    timer.current = setTimeout(() => message(''), 4500)
  }, [])
  const refresh = useCallback(() => tick((v) => v + 1), [])
  const t = translator(lang)
  const currentToken = useRef<string | null>(null)
  const signOut = useCallback(() => {
    mapMemory.current = {}
    currentToken.current = null
    setToken(null)
    setUser(null)
    setFavorites(new Set())
    setRentalSearch(undefined)
    setCompare([])
    setAtlasView('map')
    focus(undefined)
    navigate({ tab: 'home' })
    void storeToken(null).catch(() => {})
  }, [])
  const api = useMemo(
    () =>
      createApi(
        API,
        token,
        () => {
          if (currentToken.current === token) signOut()
        },
        (next) => {
          if (currentToken.current === token) void storeToken(next)
        },
      ),
    [signOut, token],
  )
  useEffect(() => {
    let here = true
    async function restore() {
      try {
        const value = await readToken()
        if (!value) return
        let current = value
        const person = await createApi(API, value, undefined, (next) => {
          current = next
          void storeToken(next)
        }).me()
        if (here) {
          currentToken.current = current
          setToken(current)
          setUser(person)
          choose(person.locale)
          if (person.role !== 'student') navigate({ tab: 'manage' })
        }
      } catch {
        if (here) toast('请重新登录 · Sign in again')
      } finally {
        if (here) setReady(true)
      }
    }
    void restore()
    return () => {
      here = false
      clearTimeout(timer.current)
    }
  }, [toast])
  useEffect(() => {
    let here = true
    api
      .features()
      .then((v) => {
        if (here) setFeatures(v)
      })
      .catch(() => {})
    if (user?.role === 'student')
      api
        .favorites()
        .then((rows) => {
          if (here) setFavorites(new Set(rows.map((p) => p.id)))
        })
        .catch(() => {})
    return () => {
      here = false
    }
  }, [api, revision, user?.role])
  useEffect(() => {
    if (!user) {
      setUnread(0)
      return
    }
    let live = true
    const sync = () => {
      if (AppState.currentState !== 'active' && Platform.OS !== 'web') return
      void api
        .get<{ count: number }>('/notifications/unread-count')
        .then((v) => {
          if (live) setUnread(v.count)
        })
        .catch(() => {})
    }
    sync()
    const timer = setInterval(sync, 12000)
    const subscription = AppState.addEventListener('change', (v) => {
      if (v === 'active') {
        sync()
        refresh()
      }
    })
    return () => {
      live = false
      clearInterval(timer)
      subscription.remove()
    }
  }, [user?.id, route, api, refresh, revision])
  useEffect(() => {
    if (Platform.OS !== 'android') return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (selected) {
        focus(undefined)
        return true
      }
      if (route.tab === 'rentals' && atlasView !== 'map') {
        setAtlasView('map')
        return true
      }
      if (route.tab === 'map' && route.id) {
        navigate({
          tab: 'me',
          sub: route.sub === 'focus' ? 'favorites' : route.sub === 'past' ? 'history' : undefined,
        })
        return true
      }
      if ((route.tab === 'me' && route.sub) || (route.tab === 'messages' && route.id)) {
        navigate({
          tab: route.tab,
          sub:
            route.sub === 'leases' && route.id
              ? 'leases'
              : route.sub === 'shortlist'
                ? 'favorites'
                : undefined,
        })
        return true
      }
      if (route.tab !== 'home' || route.sub) {
        navigate({ tab: 'home' })
        return true
      }
      return false
    })
    return () => sub.remove()
  }, [route, selected, atlasView])
  const profile = (person: User) => {
    setUser(person)
    choose(person.locale)
  }
  async function logged(session: Session) {
    const person = await createApi(API, session.accessToken).me()
    await storeToken(session.accessToken)
    currentToken.current = session.accessToken
    setToken(session.accessToken)
    profile(person)
    showLogin(false)
    message('')
    if (person.role !== 'student') {
      focus(undefined)
      navigate({ tab: 'manage' })
    }
  }
  const requireStudent = () => {
    if (!user) {
      showLogin(true)
      return false
    }
    if (user.role !== 'student') {
      toast(t('forbidden'))
      return false
    }
    return true
  }
  const go = (next: Route) => {
    focus(undefined)
    if (next.tab === 'rentals') {
      if (next.id) setRentalSearch(schoolSearch(rentalSearch, next.id))
      else if (next.q !== undefined)
        setRentalSearch(next.q.trim() ? 'wish=' + encodeURIComponent(next.q.trim()) : '')
      else if (next.query !== undefined) setRentalSearch(next.query)
      setAtlasView('map')
    }
    navigate(next)
  }
  const saving = useRef(new Set<string>())
  const toggle = (p: Property) => {
    if (!requireStudent() || saving.current.has(p.id)) return false
    saving.current.add(p.id)
    return api
      .favorite(p.id, !favorites.has(p.id))
      .then(({ isFavorite: saved }) => {
        if (token !== currentToken.current) return false
        setFavorites((old) => {
          const next = new Set(old)
          if (saved) next.add(p.id)
          else next.delete(p.id)
          return next
        })
        if (route.tab === 'me') refresh()
        return saved
      })
      .catch((e) => {
        toast(errorMessage(e, lang))
        return false
      })
      .finally(() => saving.current.delete(p.id))
  }
  const ctx: MobileState = {
    api,
    user,
    t,
    lang,
    notice,
    route,
    navigate: go,
    open: (p) => focus(p.id),
    refresh,
    revision,
    toast,
    features,
    login: () => showLogin(true),
    logged,
    profile,
    requireStudent,
    signOut: () => {
      void api
        .post('/auth/logout')
        .catch(() => {})
        .finally(signOut)
    },
    favorites,
    toggle,
  }
  const staff = !!user && user.role !== 'student'
  const atlas = route.tab === 'rentals'
  const l = pick(lang)
  const discovery =
    (route.tab === 'home' && route.sub !== 'guides') ||
    route.tab === 'map' ||
    (route.tab === 'me' && ['history', 'favorites'].includes(route.sub || ''))
  const dashboard = route.tab === 'me' && !route.sub
  const nav = [
    ['home', 'home-outline', 'home', l('首页', 'ホーム', 'Home')],
    ['map', 'map-outline', 'map', l('地图', '地図', 'Map')],
    ['messages', 'chatbubble-ellipses-outline', 'chatbubble-ellipses', l('消息', 'メッセージ', 'Chats')],
    ...(staff ? [['manage', 'briefcase-outline', 'briefcase', t('manage')] as const] : []),
    ['me', 'person-outline', 'person', l('我的', 'マイページ', 'Me')],
  ] as const
  return (
    <SkinContext.Provider value={skin}>
      <State.Provider value={ctx}>
        <SafeAreaView style={[ui.screen, { backgroundColor: '--bar' }]}>
          <View style={ui.screen}>
            <StatusBar barStyle={dark || look === 'c' || look === 'd' ? 'light-content' : 'dark-content'} />
            {ready && !selected && route.tab === 'home' && route.sub !== 'guides' && (
              <View
                style={[
                  ui.between,
                  { backgroundColor: '--panel', paddingHorizontal: 19, paddingTop: 11, paddingBottom: 4 },
                ]}
              >
                <View style={[ui.row, { gap: 6 }]}>
                  <Ionicons name="partly-sunny" color="--link" size={27} />
                  <Text style={[ui.h2, { color: '--ink', letterSpacing: -0.6 }]}>
                    {internal ? '住晴 · 内测' : '住晴 Iesora'}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={user?.nickname ?? t('signIn')}
                  onPress={() => (user ? go({ tab: 'me' }) : showLogin(true))}
                  style={[ui.row, { gap: 6, minHeight: 39 }]}
                >
                  <Ionicons name="person-circle-outline" size={20} color="--link" />
                  <Text style={[ui.label, { maxWidth: 101 }]} numberOfLines={1}>
                    {user?.nickname ?? t('signIn')}
                  </Text>
                </Pressable>
              </View>
            )}
            {((!atlas &&
              !discovery &&
              !dashboard &&
              route.tab !== 'messages' &&
              (route.tab !== 'me' || route.sub === 'agents')) ||
              !!selected) && (
              <View
                style={[
                  ui.between,
                  { paddingHorizontal: 18, paddingVertical: 9, backgroundColor: '--bar', zIndex: 1 },
                ]}
              >
                {selected ? (
                  <Button
                    mode="bar-link"
                    action={() => focus(undefined)}
                    icon="arrow-back"
                    label={t('back')}
                  />
                ) : (
                  <Pressable accessibilityRole="button" style={ui.row} onPress={() => go({ tab: 'home' })}>
                    {look !== 'a' && <Ionicons name="home" size={23} color="--sun" />}
                    <Text style={[ui.h2, { color: '--bar-ink' }]}>住晴 Iesora</Text>
                  </Pressable>
                )}
                {selected ? (
                  <ShareHome id={selected} />
                ) : (
                  <View style={[ui.row, { gap: 15 }]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={pick(lang)('换外观', '見た目を変える', 'Change the look')}
                      hitSlop={7}
                      onPress={() => showLooks(true)}
                    >
                      <Ionicons name="color-palette-outline" size={22} color="--bar-ink" />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('lang')}
                      hitSlop={9}
                      onPress={() => showLang(true)}
                    >
                      <Ionicons name="globe-outline" size={22} color="--bar-ink" />
                    </Pressable>
                    {ready && (
                      <Button
                        key={user?.id ?? 'guest'}
                        label={user ? user.nickname.slice(0, 6) : t('signIn')}
                        mode="bar"
                        action={() => (user ? go({ tab: 'me' }) : showLogin(true))}
                      />
                    )}
                  </View>
                )}
              </View>
            )}
            {!ready ? (
              <ActivityIndicator />
            ) : (
              <KeyboardAvoidingView
                style={ui.flex}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              >
                {discovery ? (
                  <View style={selected ? { display: 'none' } : ui.flex}>
                    <Discovery memory={mapMemory} />
                  </View>
                ) : atlas ? (
                  <View style={selected ? { display: 'none' } : ui.flex}>
                    <NativeAtlas
                      current={rentalSearch}
                      change={setRentalSearch}
                      view={atlasView}
                      setView={setAtlasView}
                      compare={compare}
                      setCompare={setCompare}
                      showLanguage={() => showLang(true)}
                    />
                  </View>
                ) : route.tab === 'messages' && !!route.id && !!user ? (
                  <View style={selected ? { display: 'none' } : ui.flex}>
                    <Messages key={route.id} />
                  </View>
                ) : (
                  <ScrollView
                    style={selected ? { display: 'none' } : ui.flex}
                    key={
                      route.tab + '-' + route.q + '-' + route.sub + '-' + route.id + '-' + (user?.id || '')
                    }
                    contentContainerStyle={ui.body}
                    keyboardShouldPersistTaps="handled"
                    refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} />}
                  >
                    {route.tab === 'home' ? (
                      <Home />
                    ) : route.tab === 'schools' ? (
                      <Schools />
                    ) : dashboard ? (
                      <Dashboard
                        disconnect={disconnect}
                        language={() => showLang(true)}
                        looks={() => showLooks(true)}
                      />
                    ) : route.tab === 'me' ? (
                      <Account />
                    ) : route.tab === 'manage' && staff ? (
                      <Workspace />
                    ) : (
                      <Messages />
                    )}
                  </ScrollView>
                )}
                {selected && (
                  <Focused
                    id={selected}
                    schoolId={
                      atlas
                        ? (new URLSearchParams(rentalSearch ?? '').get('schoolId') ?? undefined)
                        : undefined
                    }
                  />
                )}
              </KeyboardAvoidingView>
            )}
            {!!notice && (
              <Text accessibilityLiveRegion="polite" style={[ui.toast, { margin: 10 }]}>
                {notice}
              </Text>
            )}
            {!selected && atlas && atlasView !== 'full' && <AtlasTabs />}
            {!selected && !atlas && !(route.tab === 'messages' && route.id && user) && (
              <View
                style={[
                  ui.between,
                  { gap: 1, paddingTop: 5, paddingBottom: 4, backgroundColor: '--bar' },
                  (look === 'a' || look === 'b') && { borderTopWidth: 1, borderColor: '--line' },
                ]}
              >
                {nav.map(([k, name, activeName, label]) => (
                  <Pressable
                    key={k}
                    accessibilityRole="tab"
                    aria-selected={k === route.tab}
                    onPress={() => go({ tab: k })}
                    style={{
                      flex: 1,
                      minHeight: 53,
                      justifyContent: 'center',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    {k === 'messages' && unread > 0 && (
                      <Text
                        style={{
                          position: 'absolute',
                          top: 0,
                          right: '22%',
                          zIndex: 1,
                          backgroundColor: 'rgb(222,63,79)',
                          color: 'rgb(255,255,255)',
                          paddingHorizontal: 5,
                          lineHeight: 16,
                          minWidth: 16,
                          textAlign: 'center',
                          borderRadius: 10,
                          overflow: 'hidden',
                          fontSize: 10,
                        }}
                      >
                        {unread > 99 ? '99+' : unread}
                      </Text>
                    )}
                    <Ionicons
                      name={route.tab === k ? activeName : name}
                      size={23}
                      color={route.tab === k ? '--bar-on' : '--bar-muted'}
                    />
                    <Text
                      style={{
                        color: route.tab === k ? '--bar-on' : '--bar-muted',
                        fontSize: lang === 'en' ? 10 : 12,
                        fontWeight: '600',
                      }}
                    >
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
            {user && !user.onboarded && (
              <Sheet title={t('onboarding')} close={() => ctx.signOut()}>
                <Profile first person={user} />
              </Sheet>
            )}
            {auth && <Login close={() => showLogin(false)} />}
            {dressing && (
              <Sheet
                title={pick(lang)('换外观', '見た目を変える', 'Change the look')}
                close={() => showLooks(false)}
              >
                <Looks />
              </Sheet>
            )}
            {locale && (
              <Sheet title={t('lang')} close={() => showLang(false)}>
                {(Object.keys(languages) as Lang[]).map((k) => (
                  <Chip
                    key={k}
                    label={languages[k]}
                    selected={k === lang}
                    action={() => {
                      choose(k)
                      saveDevice({ language: k })
                      showLang(false)
                      if (user)
                        api
                          .saveProfile({ locale: k })
                          .then((u) => {
                            if (currentToken.current === token) setUser(u)
                          })
                          .catch((e) => toast(errorMessage(e, k)))
                    }}
                  />
                ))}
              </Sheet>
            )}
          </View>
        </SafeAreaView>
      </State.Provider>
    </SkinContext.Provider>
  )
}
function Focused({ id, schoolId }: { id: string; schoolId?: string }) {
  const info = useLoad('home/' + id, (api) => api.detail(id))
  const { t } = useApp()
  if (!info.data)
    return (
      <View style={ui.body}>
        {info.error ? <Button label={t('retry')} action={info.retry} /> : <ActivityIndicator />}
        <Text style={ui.muted}>{info.error}</Text>
      </View>
    )
  return <Detail schoolId={schoolId} p={info.data.property} fees={info.data.costs} />
}
