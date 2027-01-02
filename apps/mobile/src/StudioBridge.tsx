import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Modal, Platform, StyleSheet } from 'react-native'
import { WebView } from 'react-native-webview'
import { decodeStudio, pick, readStudio, type StudioPacket, type StudioState } from '@iesora/shared'
import { ActivityIndicator, SafeAreaView, Text, View } from './native'
import { Button, ui, useApp } from './base'
import { mapDocument, mapSender } from './mapSource'
import { MAP } from './session'

const web = Platform.OS === 'web'
const embedded = !web && process.env.EXPO_PUBLIC_PACKAGED_MAP === '1'
function bundled() {
  if (Platform.OS === 'android') return 'file:///android_asset/iesora-studio.html'
  const { bundleDirectory } = require('expo-file-system/legacy') as typeof import('expo-file-system/legacy')
  if (!bundleDirectory) throw Error('Missing signed resources')
  const root = bundleDirectory.replace(/\/+$/, '')
  return (root.startsWith('file://') ? root : 'file://' + root) + '/iesora-studio.html'
}
const endpoint = embedded ? bundled() : MAP.replace(/\/+$/, '') + '/studio/room'
const source = { uri: endpoint }
type Props = {
  packet: StudioPacket
  reference?: string
  close: () => void
  save: (state: StudioState) => Promise<'saved' | 'failed' | 'local'>
}
export function StudioBridge({ packet, reference, save, close }: Props) {
  const { lang, t } = useApp()
  const l = pick(lang)
  const html = useRef<HTMLIFrameElement>(null),
    native = useRef<WebView>(null)
  const loaded = useRef(false),
    saving = useRef(false)
  const [ready, mount] = useState(false),
    [broken, fail] = useState(false),
    [trial, retry] = useState(0)
  const start = useMemo(() => JSON.stringify({ action: 'start', packet }), [packet])
  const send = useCallback((text: string) => {
    if (web) html.current?.contentWindow?.postMessage(text, new URL(endpoint).origin)
    else native.current?.postMessage(text)
  }, [])
  const receive = useCallback(
    (data: unknown) => {
      const event = decodeStudio(data)
      if (!event) return
      if (event.action === 'ready') {
        send(start)
        return
      }
      if (event.action === 'mounted') {
        mount(true)
        fail(false)
        return
      }
      if (!ready) return
      if (event.action === 'close') {
        if (!saving.current) close()
        return
      }
      if (event.action !== 'save' || saving.current || event.homeId !== packet.home.id) return
      const state = readStudio(packet.home, event.state)
      const reply = (status: string) => {
        saving.current = false
        send(JSON.stringify({ action: 'stored', status }))
      }
      if (!state) {
        reply('failed')
        return
      }
      saving.current = true
      save(state).then(reply, () => reply('failed'))
    },
    [close, packet, ready, save, send, start],
  )
  useEffect(() => {
    if (!web) return
    const receiveFrame = (e: MessageEvent) => {
      if (e.source === html.current?.contentWindow && e.origin === new URL(endpoint).origin) receive(e.data)
    }
    window.addEventListener('message', receiveFrame)
    return () => window.removeEventListener('message', receiveFrame)
  }, [receive])
  // Only a same-API, public, re-encoded thumbnail is copied. Do not give the offline viewer
  // a connection, a file path, a token, or an arbitrary URL. A failed preview never blocks the tour.
  useEffect(() => {
    if (!reference || !ready || broken) return
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8000)
    void (async () => {
      const res = await fetch(reference, { credentials: 'omit', signal: controller.signal })
      if (!res.ok || Number(res.headers.get('content-length')) > 220000) return
      const file = await res.blob()
      if (file.size > 220000 || file.type !== 'image/webp' || controller.signal.aborted) return
      const reader = new FileReader()
      reader.onload = () => {
        if (!controller.signal.aborted) send(JSON.stringify({ action: 'reference', src: reader.result }))
      }
      reader.readAsDataURL(file)
    })()
      .catch(() => {})
      .finally(() => clearTimeout(timeout))
    return () => {
      controller.abort()
      clearTimeout(timeout)
    }
  }, [reference, ready, broken, send])
  useEffect(() => {
    if (ready) return
    const timer = setTimeout(() => fail(true), 15000)
    return () => clearTimeout(timer)
  }, [ready, trial])
  const back = () => (ready && !broken ? send('{"action":"return"}') : close())
  return (
    <Modal
      visible
      statusBarTranslucent
      presentationStyle="fullScreen"
      animationType="slide"
      onRequestClose={back}
    >
      <SafeAreaView style={ui.screen}>
        {web ? (
          <iframe
            key={trial}
            title="Iesora 3D"
            ref={html}
            src={endpoint}
            referrerPolicy="strict-origin-when-cross-origin"
            style={{ border: 0, width: '100%', height: '100%', display: 'block' }}
          />
        ) : (
          <WebView
            key={trial}
            ref={native}
            source={source}
            style={ui.flex}
            originWhitelist={['*']}
            allowingReadAccessToURL={embedded && Platform.OS === 'ios' ? endpoint : undefined}
            allowFileAccess={false}
            allowFileAccessFromFileURLs={false}
            allowUniversalAccessFromFileURLs={false}
            javaScriptCanOpenWindowsAutomatically={false}
            domStorageEnabled={false}
            androidLayerType="hardware"
            scrollEnabled={false}
            bounces={false}
            automaticallyAdjustContentInsets={false}
            applicationNameForUserAgent="Iesora/3.1"
            onLoadStart={() => {
              loaded.current = false
            }}
            onLoad={(e) => {
              loaded.current = mapDocument(e.nativeEvent.url, endpoint)
            }}
            onShouldStartLoadWithRequest={(r) => mapDocument(r.url, endpoint)}
            onOpenWindow={() => {}}
            onMessage={(e) => {
              if (mapSender(e.nativeEvent.url, endpoint, loaded.current, Platform.OS === 'android'))
                receive(e.nativeEvent.data)
            }}
            onHttpError={(e) => {
              if (mapDocument(e.nativeEvent.url, endpoint)) fail(true)
            }}
            onError={() => fail(true)}
            onContentProcessDidTerminate={() => fail(true)}
            onRenderProcessGone={() => fail(true)}
          />
        )}
        {(!ready || broken) && (
          <View style={styles.wait}>
            {broken ? (
              <>
                <Text style={ui.muted}>
                  {l('房间暂时无法打开', '部屋の読み込みに失敗', 'Room could not load')}
                </Text>
                <Button
                  label={t('retry')}
                  action={() => {
                    loaded.current = false
                    fail(false)
                    mount(false)
                    retry((i) => i + 1)
                  }}
                />
              </>
            ) : (
              <ActivityIndicator color="#206851" />
            )}
            <Button mode="link" label={l('返回房源', '物件に戻る', 'Back to listing')} action={close} />
          </View>
        )}
      </SafeAreaView>
    </Modal>
  )
}
const styles = StyleSheet.create({
  wait: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    gap: 18,
    backgroundColor: '--panel',
  },
})
