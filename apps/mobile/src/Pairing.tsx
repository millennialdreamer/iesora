import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AppState,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  KeyboardAvoidingView,
  ActivityIndicator,
  StatusBar,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import Constants from 'expo-constants'
import * as SecureStore from 'expo-secure-store'
import Ionicons from '@expo/vector-icons/Ionicons'
import { setLabApi, storeToken } from './session'
import { readDevice } from './device'
import { pick } from '@iesora/shared'

const key = 'iesora.lab.v1'
const network = Constants.expoConfig?.extra?.iesoraLab as { hosts: string[]; port: number } | undefined
const simulator = Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1'
const privateIp = network?.hosts.find((x) => x !== '127.0.0.1' && x !== '10.0.2.2')
const localUrl = (ip: string) => 'https://' + ip + ':' + network!.port
type Connection = { ip: string; token: string }
function usable(info: Connection) {
  return network?.hosts.includes(info.ip) && /^[a-f0-9]{64}$/.test(info.token)
}
function url(info: Connection) {
  return localUrl(info.ip) + '/p/' + info.token + '/api/v1'
}
async function limitedFetch(target: string, data?: object) {
  const timer = new AbortController()
  const timeout = setTimeout(() => timer.abort(), 8000)
  try {
    return await fetch(target, {
      method: data ? 'POST' : 'GET',
      credentials: 'omit',
      signal: timer.signal,
      ...(data && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
    })
  } finally {
    clearTimeout(timeout)
  }
}

// Root is mounted only after a successful connection. Internal builds have no public API fallback.
export function Pairing({ children }: { children: (disconnect: () => void) => ReactNode }) {
  const l = pick(readDevice().language || 'zh')
  const [ip, choose] = useState(privateIp || simulator)
  const [code, enter] = useState('')
  const [notice, explain] = useState('')
  const [active, activate] = useState<Connection>()
  const [ready, done] = useState(false)
  const [busy, setBusy] = useState(false)
  const mounted = useRef(true)
  const unreachable = l(
    '没有连上。请确认手机和电脑在同一个 Wi-Fi 下，电脑已启动住晴内测。',
    '同じ Wi-Fi に接続し、Mac のテスト用サーバーを起動してください。',
    'Connect to the same Wi-Fi and start the Iesora test service on the Mac.',
  )
  const expired = l(
    '电脑上的连接已重启，请输入新的配对码。',
    'Mac の新しい接続コードを入力してください。',
    'Enter the new pairing code from your Mac.',
  )
  const connect = useCallback((selected: Connection) => {
    if (!mounted.current || !usable(selected)) return
    setLabApi(url(selected))
    activate(selected)
    enter('')
    explain('')
  }, [])
  const reset = useCallback(async (message = '') => {
    activate(undefined)
    enter('')
    explain(message)
    await Promise.allSettled([SecureStore.deleteItemAsync(key), storeToken(null)])
  }, [])
  useEffect(() => {
    mounted.current = true
    async function restore() {
      try {
        const raw = await SecureStore.getItemAsync(key)
        if (!raw) return
        const saved: Connection = JSON.parse(raw)
        if (!usable(saved)) {
          await reset(expired)
          return
        }
        choose(saved.ip)
        const res = await limitedFetch(url(saved) + '/health')
        if (res.ok) connect(saved)
        else if (res.status === 403) await reset(expired)
        else explain(unreachable)
      } catch {
        explain(unreachable)
      } finally {
        if (mounted.current) done(true)
      }
    }
    void restore()
    return () => {
      mounted.current = false
    }
  }, [connect, reset, expired, unreachable])
  useEffect(() => {
    if (!active) return
    const sub = AppState.addEventListener('change', (status) => {
      if (status === 'active')
        void limitedFetch(url(active) + '/health')
          .then((r) => {
            if (r.status === 403) void reset(expired)
          })
          .catch(() => {})
    })
    return () => sub.remove()
  }, [active, reset, expired])
  async function pair() {
    if (busy || code.length !== 8 || !network?.hosts.includes(ip)) return
    setBusy(true)
    explain('')
    try {
      const r = await limitedFetch(localUrl(ip) + '/pair', { code })
      if (!r.ok) {
        explain(
          r.status === 429
            ? l(
                '配对码已过期或操作频繁。请稍后再试，或重启内测入口。',
                '時間をおくか、サーバーを再起動してください。',
                'Try later or restart the test service for a new code.',
              )
            : l(
                '配对码不匹配，请核对电脑上的 8 位数字。',
                '8 桁のコードを確認してください。',
                'Check the 8 digits on your Mac.',
              ),
        )
        return
      }
      const info: Connection = { ip, token: (await r.json()).token }
      if (!usable(info)) throw Error('Invalid pairing response')
      await storeToken(null)
      await SecureStore.setItemAsync(key, JSON.stringify(info))
      connect(info)
    } catch {
      explain(unreachable)
    } finally {
      setBusy(false)
    }
  }
  if (active) return <>{children(() => void reset())}</>
  const disabled = !network || busy || code.length !== 8
  return (
    <SafeAreaView style={s.page}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          <View style={s.row}>
            <Ionicons name="partly-sunny" size={30} color="#0b634d" />
            <Text style={s.brand}>住晴 Iesora</Text>
            <Text style={s.badge}>{l('内测', '社内用', 'Internal')}</Text>
          </View>
          {!ready ? (
            <ActivityIndicator size="large" color="#0b634d" />
          ) : (
            <>
              <View style={{ gap: 12 }}>
                <Text style={s.title}>{l('连接你的 Mac', 'Mac に接続', 'Pair with your Mac')}</Text>
                <Text style={s.secondary}>
                  {l(
                    '手机和电脑连上同一个 Wi-Fi。启动电脑上的「住晴内测」，输入屏幕上的 8 位配对码。',
                    'Mac と同じ Wi-Fi で住晴テストを起動し、8 桁のコードを入力します。',
                    'Join the same Wi-Fi as your Mac. Start Iesora on the Mac and enter its 8-digit pairing code.',
                  )}
                </Text>
              </View>
              <View style={{ gap: 13 }}>
                <TextInput
                  accessibilityLabel={l('8 位配对码', '接続コード', 'Pairing code')}
                  placeholder="•••• ••••"
                  placeholderTextColor="#95aaa4"
                  value={code}
                  onChangeText={(v) => enter(v.replace(/\D/g, '').slice(0, 8))}
                  secureTextEntry
                  autoComplete="off"
                  keyboardType="number-pad"
                  editable={!busy}
                  onSubmitEditing={() => void pair()}
                  style={s.input}
                />
                {!!notice && (
                  <Text accessibilityRole="alert" style={s.error}>
                    {notice}
                  </Text>
                )}
                <Pressable
                  style={({ pressed }) => [s.button, disabled && s.inactive, pressed && { opacity: 0.75 }]}
                  accessibilityRole="button"
                  disabled={disabled}
                  onPress={() => void pair()}
                >
                  {busy ? (
                    <ActivityIndicator color="white" />
                  ) : (
                    <Text style={s.submit}>{l('配对并进入', '接続する', 'Pair and continue')}</Text>
                  )}
                </Pressable>
              </View>
              <View style={s.note}>
                <Ionicons name="shield-checkmark-outline" size={20} color="#0b634d" />
                <Text style={[s.secondary, { flex: 1, fontSize: 14 }]}>
                  {l(
                    '仅使用测试身份。咨询、预约和申请会写入电脑的测试数据库，请勿填写真实个人信息。',
                    'テスト専用です。情報は Mac に保存されます。実際の個人情報を入力しないでください。',
                    'Only use test identities. Actions write to the test database on your Mac. Avoid real personal data.',
                  )}
                </Text>
              </View>
              {privateIp && (
                <Pressable
                  disabled={busy}
                  style={s.switch}
                  accessibilityRole="button"
                  onPress={() => {
                    choose(ip === simulator ? privateIp : simulator)
                    explain('')
                    enter('')
                  }}
                >
                  <Text style={{ color: '#497267' }}>
                    {ip === simulator
                      ? l('模拟器模式 · 切回手机', '実機に戻す', 'Simulator mode · use phone')
                      : l('使用模拟器连接', 'シミュレータで接続', 'Use simulator')}
                  </Text>
                </Pressable>
              )}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f7faf7' },
  content: {
    width: '100%',
    maxWidth: 530,
    flexGrow: 1,
    paddingHorizontal: 26,
    paddingVertical: 34,
    alignSelf: 'center',
    justifyContent: 'center',
    gap: 27,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  brand: { fontSize: 21, fontWeight: '800', color: '#112f28', letterSpacing: -0.6 },
  badge: {
    fontSize: 12,
    fontWeight: '600',
    backgroundColor: '#e0f2e9',
    color: '#0b634d',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  title: { fontSize: 32, fontWeight: '800', color: '#112f28', letterSpacing: -0.65 },
  secondary: { color: '#526d65', fontSize: 16, lineHeight: 24 },
  input: {
    backgroundColor: 'white',
    color: '#112f28',
    textAlign: 'center',
    fontSize: 26,
    letterSpacing: 7,
    minHeight: 70,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: '#bcd1c6',
    paddingHorizontal: 8,
  },
  button: {
    minHeight: 56,
    borderRadius: 17,
    backgroundColor: '#0b634d',
    alignItems: 'center',
    justifyContent: 'center',
  },
  submit: { color: 'white', fontWeight: '700', fontSize: 17 },
  inactive: { backgroundColor: '#68887d' },
  error: { color: '#9b3721', fontSize: 14, lineHeight: 20 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  switch: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
})
