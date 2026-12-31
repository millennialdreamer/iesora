import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import {
  ActivityIndicator,
  BackHandler,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  useColorScheme,
} from 'react-native'
import { Pressable, Text, View, ScrollView, SafeAreaView, Dark } from './src/native'
import { useDevice } from './src/device'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import {
  createApi,
  translator,
  errorMessage,
  languages,
  type User,
  type Session,
  type Features,
  type Property,
  type Lang,
} from '@iesora/shared'
import { API, readToken, storeToken } from './src/session'
import {
  State,
  useApp,
  useLoad,
  ui,
  color,
  Ionicons,
  Sheet,
  Chip,
  Button,
  type Route,
  type MobileState,
} from './src/base'
import { Home, Schools } from './src/Browse'
import { NativeAtlas, AtlasTabs, type AtlasView } from './src/NativeAtlas'
import { schoolSearch } from './src/NativeAtlasFilters'
import { Login, Profile } from './src/Auth'
import { Detail } from './src/Detail'
import { Messages } from './src/Messages'
import { Account, Workspace } from './src/Records'

export default function App() {
  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  )
}
function Root() {
  const [route, navigate] = useState<Route>(() => {
    if (
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('tab') === 'rentals'
    )
      return { tab: 'rentals' }
    return { tab: 'home' }
  })
  const { theme } = useDevice()
  const system = useColorScheme()
  const dark = (theme ?? system) === 'dark'
  const [rentalSearch, setRentalSearch] = useState<string>()
  const [atlasView, setAtlasView] = useState<AtlasView>('map')
  const [compare, setCompare] = useState<string[]>([])
  const [selected, focus] = useState<string>()
  const [auth, showLogin] = useState(false)
  const [locale, showLang] = useState(false)
  const [lang, choose] = useState<Lang>('zh')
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
      if (route.tab !== 'home') {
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
  const toggle = (p: Property) => {
    if (!requireStudent()) return
    api
      .favorite(p.id, !favorites.has(p.id))
      .then(({ isFavorite: saved }) => {
        if (token !== currentToken.current) return
        setFavorites((old) => {
          const next = new Set(old)
          if (saved) next.add(p.id)
          else next.delete(p.id)
          return next
        })
        if (route.tab === 'me') refresh()
      })
      .catch((e) => toast(errorMessage(e, lang)))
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
  const nav = [
    ['home', 'compass-outline'],
    ['rentals', 'home-outline'],
    staff ? (['manage', 'briefcase-outline'] as const) : (['schools', 'school-outline'] as const),
    ['messages', 'chatbubbles-outline'],
    ['me', 'person-outline'],
  ] as const
  return (
    <Dark.Provider value={dark}>
      <State.Provider value={ctx}>
        <SafeAreaView style={ui.screen}>
          <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
          {(!atlas || !!selected) && (
            <View style={[ui.between, { paddingHorizontal: 18, paddingVertical: 9 }]}>
              {selected ? (
                <Button mode="link" action={() => focus(undefined)} icon="arrow-back" label={t('back')} />
              ) : (
                <Pressable accessibilityRole="button" style={ui.row} onPress={() => go({ tab: 'home' })}>
                  <Ionicons name="home" size={24} color={color.orange} />
                  <Text style={ui.h2}>住晴 Iesora</Text>
                </Pressable>
              )}
              <View style={ui.row}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('lang')}
                  hitSlop={9}
                  onPress={() => showLang(true)}
                >
                  <Ionicons name="globe-outline" size={22} color={color.ink} />
                </Pressable>
                {ready && (
                  <Button
                    key={user?.id ?? 'guest'}
                    label={user ? user.nickname.slice(0, 6) : t('signIn')}
                    mode="soft"
                    action={() => (user ? go({ tab: 'me' }) : showLogin(true))}
                  />
                )}
              </View>
            </View>
          )}
          {!ready ? (
            <ActivityIndicator />
          ) : (
            <KeyboardAvoidingView style={ui.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
              {atlas ? (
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
          {!selected && !atlas && (
            <View style={[ui.between, ui.line, { gap: 1, paddingTop: 9, paddingBottom: 7 }]}>
              {nav.map(([k, name]) => (
                <Pressable
                  key={k}
                  accessibilityRole="tab"
                  aria-selected={k === route.tab}
                  onPress={() => go({ tab: k })}
                  style={{ flex: 1, alignItems: 'center', gap: 4 }}
                >
                  <Ionicons name={name} size={21} color={route.tab === k ? color.deep : color.muted} />
                  <Text
                    style={{
                      color: route.tab === k ? color.deep : color.muted,
                      fontSize: lang === 'en' ? 10 : 12,
                      fontWeight: '600',
                    }}
                  >
                    {t(k)}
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
          {locale && (
            <Sheet title={t('lang')} close={() => showLang(false)}>
              {(Object.keys(languages) as Lang[]).map((k) => (
                <Chip
                  key={k}
                  label={languages[k]}
                  selected={k === lang}
                  action={() => {
                    choose(k)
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
        </SafeAreaView>
      </State.Provider>
    </Dark.Provider>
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
