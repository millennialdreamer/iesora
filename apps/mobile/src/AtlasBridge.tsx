import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Linking, Platform, StyleSheet } from 'react-native'
import { Text, View, useSkin, ActivityIndicator } from './native'
import { WebView } from 'react-native-webview'
import { mapDocument, mapSender, isMapCredit } from './mapSource'
import {
  atlasEvent,
  deliverAtlasEvent,
  makeFrame,
  mapChangeText,
  type AtlasFrame,
  readAtlasMessage,
  type AtlasActions,
  type AtlasBounds,
  type AtlasModel,
} from '@iesora/shared'
import { Button, useApp, ui } from './base'
import { MAP } from './session'

const web = Platform.OS === 'web'
const origin = MAP.replace(/\/+$/, '')
// Production bundles contain the renderer and base tiles. Expo Go and Web still use the dev host.
const embedded = !web && process.env.EXPO_PUBLIC_PACKAGED_MAP === '1'
const localMap = () => {
  if (Platform.OS === 'android') return 'file:///android_asset/iesora-atlas.html'
  // Only the iOS binary needs its signed bundle path. Web and Android never load this module.
  const { bundleDirectory } = require('expo-file-system/legacy') as typeof import('expo-file-system/legacy')
  if (!bundleDirectory) throw new Error('Missing app resource directory')
  const bundle = bundleDirectory.replace(/\/+$/, '')
  return (bundle.startsWith('file://') ? bundle : 'file://' + bundle) + '/iesora-atlas.html'
}
const endpoint = embedded ? localMap() : origin + '/map/atlas'
const source = { uri: endpoint }
const credit = (url: string) => {
  if (isMapCredit(url)) void Linking.openURL(url).catch(() => undefined)
}

type Props = AtlasActions & AtlasModel & { onList: () => void; start?: AtlasBounds }
export function AtlasBridge(props: Props) {
  const { lang, t } = useApp()
  const { look } = useSkin()
  const frame = useRef<HTMLIFrameElement>(null)
  const native = useRef<WebView>(null)
  const loaded = useRef(false)
  const [attempt, retry] = useState(0)
  const [ready, setReady] = useState(false)
  const [failed, fail] = useState(false)
  const {
    explore,
    spotlight,
    keepAll,
    camera,
    pins,
    route,
    monthlyMax,
    properties,
    school,
    station,
    selected,
    budget,
    mode,
    expanded,
    detail,
    seen,
    saved,
    poly,
    dark,
    places,
    start,
  } = props
  const fixed = useMemo(
    () => ({
      ...makeFrame(
        {
          explore,
          spotlight,
          keepAll,
          pins,
          monthlyMax,
          properties,
          school,
          station,
          budget,
          mode: 'monthly',
          expanded,
          detail,
          seen,
          saved,
          poly,
          dark,
          look,
          places,
        },
        lang,
      ),
      ...(start && { bounds: start }),
    }),
    [
      start,
      explore,
      spotlight,
      keepAll,
      pins,
      monthlyMax,
      properties,
      school,
      station,
      budget,
      expanded,
      detail,
      seen,
      saved,
      poly,
      dark,
      look,
      places,
      lang,
    ],
  )
  const state = useMemo<AtlasFrame>(
    () => ({ ...fixed, camera, route, mode: spotlight?.cost ?? mode, selected }),
    [fixed, camera, route, mode, selected, spotlight],
  )
  const partial = useRef(false),
    version = useRef(0)
  const previous = useRef<AtlasFrame | undefined>(undefined)
  const send = useCallback(
    (force = false) => {
      if (!force && previous.current === state) return
      const update = !force && partial.current && previous.current?.homes === state.homes
      const payload = update
        ? mapChangeText(state, version.current)
        : JSON.stringify({ ...state, revision: ++version.current })
      if (web) frame.current?.contentWindow?.postMessage(payload, new URL(origin).origin)
      else native.current?.postMessage(payload)
      previous.current = state
    },
    [state],
  )
  const receive = useCallback(
    (data: unknown) => {
      const event = atlasEvent.safeParse(readAtlasMessage(data))
      if (!event.success) return
      if (event.data.action === 'ready') {
        partial.current = !!event.data.partial
        setReady(true)
        fail(false)
        send(true)
      } else deliverAtlasEvent(event.data, props, state)
    },
    [props, state, send],
  )
  useEffect(() => {
    if (!web) return
    const onMessage = (event: MessageEvent) => {
      if (event.source === frame.current?.contentWindow && event.origin === new URL(origin).origin)
        receive(event.data)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [receive])
  useEffect(() => {
    if (ready) {
      send()
      return
    }
    const timer = setTimeout(() => fail(true), 12000)
    return () => clearTimeout(timer)
  }, [send, ready, attempt])
  return (
    <View style={styles.container}>
      {web ? (
        <iframe
          key={attempt}
          title={t('map')}
          ref={frame}
          src={endpoint}
          referrerPolicy="strict-origin-when-cross-origin"
          style={{ border: 0, width: '100%', height: '100%', display: 'block' }}
        />
      ) : (
        <WebView
          key={attempt}
          ref={native}
          source={source}
          style={styles.container}
          originWhitelist={['*']}
          allowingReadAccessToURL={embedded && Platform.OS === 'ios' ? endpoint : undefined}
          allowFileAccess={false}
          allowFileAccessFromFileURLs={false}
          allowUniversalAccessFromFileURLs={false}
          javaScriptCanOpenWindowsAutomatically={false}
          applicationNameForUserAgent="Iesora/3.0"
          onLoadStart={() => {
            loaded.current = false
          }}
          onLoad={(e) => {
            loaded.current = mapDocument(e.nativeEvent.url, endpoint)
          }}
          onOpenWindow={(e) => credit(e.nativeEvent.targetUrl)}
          onMessage={(e) => {
            if (mapSender(e.nativeEvent.url, endpoint, loaded.current, Platform.OS === 'android'))
              receive(e.nativeEvent.data)
          }}
          onError={() => fail(true)}
          onHttpError={(e) => {
            if (mapDocument(e.nativeEvent.url, endpoint)) fail(true)
          }}
          onShouldStartLoadWithRequest={(r) => {
            if (mapDocument(r.url, endpoint)) return true
            credit(r.url)
            return false
          }}
        />
      )}
      {(!ready || failed) && (
        <View style={styles.wait}>
          {failed ? (
            <>
              <Text style={ui.muted}>{t('mapError')}</Text>
              <View style={ui.row}>
                <Button
                  mode="soft"
                  label={t('retry')}
                  action={() => {
                    loaded.current = false
                    fail(false)
                    setReady(false)
                    retry((n) => n + 1)
                  }}
                />
                <Button label={t(detail ? 'viewMap' : 'list')} action={props.onList} />
              </View>
            </>
          ) : (
            <ActivityIndicator color="#13665c" />
          )}
        </View>
      )}
    </View>
  )
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#edf2ee', overflow: 'hidden' },
  wait: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#f0f5f2',
    padding: 16,
    gap: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
