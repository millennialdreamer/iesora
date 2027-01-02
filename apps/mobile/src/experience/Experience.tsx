import { useEffect, useRef, useState, useMemo, useCallback } from 'react'
import { Platform, StatusBar, BackHandler, KeyboardAvoidingView } from 'react-native'
import { useFonts } from 'expo-font'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { languages, pick, translator, type Lang, type Property } from '@iesora/shared'
import { sampleHome, sampleCosts } from '../../../web/src/experience/catalog'
import black from '../../assets/fonts/sans-black.ttf'
import serif from '../../assets/fonts/serif-bold.ttf'
import { Pressable, Text, View, ScrollView, SafeAreaView, SkinContext, makeSkin } from '../native'
import { useColorScheme } from 'react-native'
import { useDevice, saveDevice } from '../device'
import { State, type MobileState, type Route, ui, Button, Chip, Sheet, Ionicons } from '../base'
import { Looks } from '../looks/parts'
import { Discovery, type MapMemory } from '../Discovery'
import { Detail, ShareHome } from '../Detail'
import { Application, Chat, Conversations, Personal, useHistory } from './Screens'
import { history } from './store'

export default function Experience() {
  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  )
}

function Root() {
  const [fonts] = useFonts({ IesoraBlack: black, IesoraSerif: serif })
  const [route, navigate] = useState<Route>({ tab: 'home' })
  const [detail, focus] = useState<Property>()
  const [settings, show] = useState<'lang' | 'look'>()
  const [notice, message] = useState('')
  const memory = useRef<MapMemory>({})
  const sys = useColorScheme(),
    device = useDevice()
  const lang = device.language ?? 'zh',
    look = device.look ?? 'b',
    dark = (device.theme ?? sys) === 'dark'
  const skin = useMemo(() => makeSkin(look, dark, lang, fonts), [look, dark, lang, fonts])
  const data = useHistory()
  const favorites = useMemo(() => new Set(data.saved), [data.saved])
  const t = translator(lang),
    l = pick(lang)
  const [revision, refresh] = useState(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const toast = useCallback((value: string) => {
    clearTimeout(timer.current)
    message(value)
    timer.current = setTimeout(() => message(''), 3000)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  function go(next: Route) {
    focus(undefined)
    navigate(next)
  }
  useEffect(() => {
    if (Platform.OS !== 'android') return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (detail) {
        focus(undefined)
        return true
      }
      if (route.tab === 'messages' && route.id) navigate({ tab: 'messages' })
      else if (route.tab === 'map' && route.id)
        navigate({ tab: 'me', sub: route.sub === 'past' ? 'history' : 'favorites' })
      else if (route.tab === 'me' && route.sub) navigate({ tab: 'me' })
      else if (route.tab !== 'home') navigate({ tab: 'home' })
      else return false
      return true
    })
    return () => sub.remove()
  }, [detail, route])
  const ctx: MobileState = {
    api: history.api,
    user: null,
    features: { community: false, stays: false, cashback: false, payment: false },
    t,
    route,
    navigate: go,
    lang,
    notice,
    toast,
    favorites,
    toggle: (p) => history.toggle(p.id),
    open: (p) => focus(sampleHome(p.id)),
    revision,
    refresh: () => refresh((n) => n + 1),
    requireStudent: () => true,
    login: () => go({ tab: 'me' }),
    logged: async () => {},
    profile: () => {},
    signOut: () => go({ tab: 'home' }),
  }
  const main =
    route.tab === 'home' ||
    route.tab === 'map' ||
    (route.tab === 'me' && ['favorites', 'history'].includes(route.sub || ''))
  const chat = route.tab === 'messages' && route.id ? sampleHome(route.id) : undefined
  const nav = [
    ['home', 'home-outline', 'home', l('首页', 'ホーム', 'Home')],
    ['map', 'map-outline', 'map', l('地图', '地図', 'Map')],
    ['messages', 'chatbubble-ellipses-outline', 'chatbubble-ellipses', l('消息', 'メッセージ', 'Chats')],
    ['me', 'person-outline', 'person', l('我的', 'マイページ', 'Me')],
  ] as const
  return (
    <SkinContext.Provider value={skin}>
      <State.Provider value={ctx}>
        <SafeAreaView style={[ui.screen, { backgroundColor: '--bar' }]}>
          <StatusBar barStyle={dark || look === 'c' || look === 'd' ? 'light-content' : 'dark-content'} />
          {detail ? (
            <View style={[ui.between, { paddingHorizontal: 18, backgroundColor: '--bar', minHeight: 53 }]}>
              <Button mode="bar-link" icon="arrow-back" label={t('back')} action={() => focus(undefined)} />
              <Text style={[ui.label, { color: '--bar-muted' }]}>
                {l('体验房源', 'サンプル物件', 'Sample home')}
              </Text>
              <ShareHome id={detail.id} />
            </View>
          ) : route.tab === 'home' ? (
            <View
              style={[ui.between, { paddingHorizontal: 18, minHeight: 56, backgroundColor: '--panel' }]}
            >
              <View style={[ui.row, { gap: 6 }]}>
                <Ionicons name="partly-sunny" size={27} color="--link" />
                <Text style={[ui.h2, { letterSpacing: -0.7 }]}>住晴 Iesora</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={l('体验版说明', 'デモの説明', 'About the demo')}
                onPress={() => go({ tab: 'me' })}
                style={[ui.row, { minHeight: 44, gap: 4 }]}
              >
                <Text style={[ui.muted, { color: '--link' }]}>{l('体验版', 'デモ', 'Demo')}</Text>
                <Ionicons name="person-circle-outline" size={23} color="--link" />
              </Pressable>
            </View>
          ) : null}
          {history.temporary() && (
            <Text style={ui.note}>
              {l(
                '存储暂不可用，这次记录在退出后可能丢失。',
                '保存できません。終了すると記録が消える場合があります。',
                'Storage is unavailable. Records may be lost on exit.',
              )}
            </Text>
          )}
          <KeyboardAvoidingView
            style={[ui.flex, { backgroundColor: '--paper' }]}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <View style={detail ? { display: 'none' } : ui.flex}>
              {main ? (
                <Discovery memory={memory} />
              ) : chat ? (
                <Chat key={chat.id} p={chat} />
              ) : (
                <ScrollView
                  key={route.tab + '/' + route.sub}
                  style={ui.flex}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={ui.body}
                >
                  {route.tab === 'messages' ? (
                    <Conversations />
                  ) : (
                    <Personal looks={() => show('look')} language={() => show('lang')} />
                  )}
                </ScrollView>
              )}
            </View>
            {detail && (
              <Detail
                key={detail.id}
                p={detail}
                fees={sampleCosts(detail.id)}
                renderApplication={(close) => <Application p={detail} close={close} />}
              />
            )}
            {!!notice && (
              <Text accessibilityLiveRegion="polite" style={[ui.toast, { margin: 10 }]}>
                {notice}
              </Text>
            )}
          </KeyboardAvoidingView>
          {!chat && !detail && (
            <View
              style={[
                ui.between,
                { paddingVertical: 5, backgroundColor: '--bar', borderTopWidth: 1, borderColor: '--line' },
              ]}
            >
              {nav.map(([key, icon, on, label]) => {
                const selected = route.tab === key,
                  color = selected ? '--bar-on' : '--bar-muted'
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="tab"
                    aria-selected={selected}
                    accessibilityLabel={label}
                    style={{
                      flex: 1,
                      minHeight: 54,
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                    }}
                    onPress={() => go({ tab: key })}
                  >
                    <Ionicons name={selected ? on : icon} size={23} color={color} />
                    <Text style={{ color, fontSize: 12, fontWeight: '600' }}>{label}</Text>
                  </Pressable>
                )
              })}
            </View>
          )}
          {settings === 'look' && (
            <Sheet title={l('换外观', '着せ替え', 'Appearance')} close={() => show(undefined)}>
              <Looks />
            </Sheet>
          )}
          {settings === 'lang' && (
            <Sheet title={t('lang')} close={() => show(undefined)}>
              {(Object.keys(languages) as Lang[]).map((k) => (
                <Chip
                  key={k}
                  label={languages[k]}
                  selected={k === lang}
                  action={() => {
                    saveDevice({ language: k })
                    show(undefined)
                  }}
                />
              ))}
            </Sheet>
          )}
        </SafeAreaView>
      </State.Provider>
    </SkinContext.Provider>
  )
}
