import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Linking, Platform, StyleSheet } from 'react-native'
import { Text, View, useSkin, ActivityIndicator } from './native'
import { WebView } from 'react-native-webview'
import {
  atlasEvent,
  deliverAtlasEvent,
  makeFrame,
  readAtlasMessage,
  type AtlasActions,
  type AtlasBounds,
  type AtlasModel,
} from '@iesora/shared'
import { Button, useApp, ui } from './base'
import { MAP } from './session'

const web = Platform.OS === 'web'
const origin = MAP.replace(/\/+$/, '')
const endpoint = origin + '/map/atlas'
const source = { uri: endpoint }

type Props = AtlasActions & AtlasModel & { onList: () => void; start?: AtlasBounds }
export function AtlasBridge(props: Props) {
  const { lang, t } = useApp()
  const { look } = useSkin()
  const frame = useRef<HTMLIFrameElement>(null)
  const native = useRef<WebView>(null)
  const [attempt, retry] = useState(0)
  const [ready, setReady] = useState(false)
  const [failed, fail] = useState(false)
  const {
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
  const state = useMemo(
    () => ({
      ...makeFrame(
        {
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
          look,
          places,
        },
        lang,
      ),
      ...(start && { bounds: start }),
    }),
    [
      start,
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
      look,
      places,
      lang,
    ],
  )
  const payload = JSON.stringify(state)
  const send = useCallback(() => {
    if (web) frame.current?.contentWindow?.postMessage(payload, new URL(origin).origin)
    else native.current?.postMessage(payload)
  }, [payload])
  const receive = useCallback(
    (data: unknown) => {
      const event = atlasEvent.safeParse(readAtlasMessage(data))
      if (!event.success) return
      if (event.data.action === 'ready') {
        setReady(true)
        fail(false)
        send()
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
          onLoad={send}
          referrerPolicy="strict-origin-when-cross-origin"
          style={{ border: 0, width: '100%', height: '100%', display: 'block' }}
        />
      ) : (
        <WebView
          key={attempt}
          ref={native}
          source={source}
          style={styles.container}
          originWhitelist={['http://*', 'https://*']}
          javaScriptCanOpenWindowsAutomatically={false}
          applicationNameForUserAgent="Iesora/1.0"
          onMessage={(e) => {
            if (e.nativeEvent.url === endpoint) receive(e.nativeEvent.data)
          }}
          onLoadEnd={send}
          onError={() => fail(true)}
          onHttpError={(e) => {
            if (e.nativeEvent.url === endpoint) fail(true)
          }}
          onShouldStartLoadWithRequest={(r) => {
            if (r.url === endpoint || r.url === 'about:blank') return true
            if (r.url.startsWith('https://www.openstreetmap.org/')) void Linking.openURL(r.url)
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
