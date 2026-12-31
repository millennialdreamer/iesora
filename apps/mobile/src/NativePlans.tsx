import { useEffect, useMemo, useRef, useState } from 'react'
import { Linking, Animated, PanResponder, StyleSheet } from 'react-native'
import { AnimatedView, Pressable, Text, View } from './native'
import {
  alertChannels,
  type AlertWay,
  frequencies,
  frequencyText,
  knownInitial,
  pick,
  searchName,
  searchQuery,
  tripText,
  visitNews,
  visitOf,
  yen,
  type Chip as Label,
  type HideReason,
  type Property,
  type Visit,
} from '@iesora/shared'
import { Button, Chip, Ionicons, Sheet, ui, useApp, useLoad, useWork, Wait } from './base'
import { StatusPills } from './NativeAtlasCard'
import { NativeAtlasPhoto } from './NativeAtlasPhoto'
import { green, line, muted } from './NativeAtlasTexts'
import { hideHome, readDevice, saveDevice, unhideHome, useDevice } from './device'

export function SaveSearch({
  params,
  chips,
  homes,
}: {
  params: URLSearchParams
  chips: Label[]
  homes: Property[]
}) {
  const { lang, user, api, toast, refresh } = useApp()
  const l = pick(lang)
  const { searches } = useDevice()
  const { run, busy } = useWork()
  const query = searchQuery(params)
  const saved = searches.some((s) => s.query === query)
  const student = user?.role === 'student'
  const press = () =>
    run(async () => {
      if (saved) {
        if (student) {
          const stored = (await api.searches()).find((s) => s.query === query)
          if (stored) await api.removeSearch(stored.id)
          refresh()
        }
        saveDevice((d) => ({ searches: d.searches.filter((s) => s.query !== query) }))
        toast(l('不再提醒这组条件', 'この条件の通知を止めました', 'Stopped watching this search'))
        return
      }
      const name = searchName(chips, lang)
      if (student) {
        await api.saveSearch({ name, query })
        refresh()
      }
      const entry = { id: query, name, query, ...visitOf(homes) }
      saveDevice((d) => ({ searches: [entry, ...d.searches].slice(0, 10) }))
      toast(
        student
          ? l(
              '存好了，有新房每天告诉你一次',
              '保存しました。新着を1日1回お知らせします',
              'Saved. New homes arrive as one daily note',
            )
          : l(
              '存在这台设备上了，下次来会标出新房',
              'この端末に保存しました。次回、新着を表示します',
              'Saved here. New homes are marked on your next visit',
            ),
      )
    })
  return (
    <Tool
      icon={saved ? 'notifications' : 'notifications-outline'}
      label={
        saved
          ? l('已在留意新房', '新着を通知中', 'Watching')
          : l('有新房告诉我', '新着を通知', 'Tell me about new homes')
      }
      disabled={busy}
      press={press}
    />
  )
}
export function Tool({
  icon,
  label,
  press,
  disabled,
}: {
  icon: 'notifications' | 'notifications-outline' | 'albums-outline'
  label: string
  press: () => void
  disabled?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={press}
      style={s.tool}
    >
      <Ionicons name={icon} size={15} color={green} />
      <Text style={s.toolText} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  )
}
/** Remembered once per launch, so opening another tab does not wipe out the news. */
let earlier: Visit | undefined | null = null
export function NewsBar({ rows }: { rows?: readonly Property[] }) {
  const { lang, open } = useApp()
  const l = pick(lang)
  if (earlier === null && rows) earlier = readDevice().visit
  useEffect(() => {
    if (rows?.length) saveDevice({ visit: visitOf(rows) })
  }, [rows])
  const { fresh, cheaper } = visitNews(earlier ?? undefined, rows ?? [])
  const [closed, close] = useState(false)
  if (closed || (!fresh.length && !cheaper.length)) return null
  return (
    <View style={[ui.note, ui.tight]}>
      <View style={ui.between}>
        <Text style={[ui.label, ui.flex]}>
          {[
            fresh.length &&
              l(
                '上次之后新增 ' + fresh.length + ' 套',
                '前回から新着' + fresh.length + '件',
                fresh.length + ' new since last time',
              ),
            cheaper.length &&
              l(cheaper.length + ' 套降价', cheaper.length + '件値下げ', cheaper.length + ' cheaper'),
          ]
            .filter(Boolean)
            .join(l('，', '、', ', '))}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={l('知道了', '閉じる', 'Dismiss')}
          hitSlop={9}
          onPress={() => close(true)}
        >
          <Ionicons name="close" size={17} color={muted} />
        </Pressable>
      </View>
      {[...cheaper, ...fresh].slice(0, 3).map((p) => (
        <Button key={p.id} mode="link" label={p.title + ' · ' + yen(p.monthly)} action={() => open(p)} />
      ))}
    </View>
  )
}
const reasons: HideReason[] = ['price', 'far', 'old', 'small']
/** Appears right after a home is hidden: say why, or take it back. */
export function HiddenBar({ p, close }: { p: Property; close: () => void }) {
  const { lang } = useApp()
  const l = pick(lang)
  const text = {
    price: l('太贵', '高い', 'Too expensive'),
    far: l('太远', '遠い', 'Too far'),
    old: l('太旧', '古い', 'Too old'),
    small: l('太小', '狭い', 'Too small'),
    other: '',
  }
  return (
    <View style={[ui.note, ui.tight]} accessibilityLiveRegion="polite">
      <View style={ui.between}>
        <Text style={[ui.label, ui.flex]} numberOfLines={1}>
          {l('已隐藏 ', '非表示：', 'Hidden: ') + p.title}
        </Text>
        <Button
          mode="link"
          icon="arrow-undo-outline"
          label={l('撤回', '元に戻す', 'Undo')}
          action={() => {
            unhideHome(p.id)
            close()
          }}
        />
      </View>
      <View style={ui.row}>
        {reasons.map((r) => (
          <Chip
            key={r}
            label={text[r]}
            action={() => {
              saveDevice((d) => ({ hidden: { ...d.hidden, [p.id]: r } }))
              close()
            }}
          />
        ))}
      </View>
    </View>
  )
}
/** One home at a time: right keeps it, left skips it. The buttons do the same. */
export function Deck({ homes, close }: { homes: Property[]; close: () => void }) {
  const { lang, favorites, toggle, open, user, login, navigate } = useApp()
  const l = pick(lang)
  // The queue is fixed when the deck opens; hiding a card must not reshuffle the rest.
  const [queue] = useState(() => homes.filter((p) => !favorites.has(p.id)))
  const [past, remember] = useState<boolean[]>([])
  const [x] = useState(() => new Animated.Value(0))
  const p = queue[past.length]
  const decide = (keep: boolean) => {
    if (!p) return
    if (keep && !user) {
      x.setValue(0)
      login()
      return
    }
    Animated.timing(x, { toValue: keep ? 520 : -520, duration: 170, useNativeDriver: false }).start(() => {
      if (keep) toggle(p)
      else hideHome(p.id)
      remember((old) => [...old, keep])
      x.setValue(0)
    })
  }
  const act = useRef(decide)
  useEffect(() => {
    act.current = decide
  })
  const drag = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, { dx, dy }) => Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(dy),
        onPanResponderMove: (_, { dx }) => x.setValue(dx),
        onPanResponderRelease: (_, { dx }) => {
          if (Math.abs(dx) > 90) act.current(dx > 0)
          else Animated.spring(x, { toValue: 0, useNativeDriver: false }).start()
        },
        onPanResponderTerminate: () => x.setValue(0),
      }),
    [x],
  )
  const undo = () => {
    const last = queue[past.length - 1]
    if (!last) return
    if (past.at(-1)) {
      if (favorites.has(last.id)) toggle(last)
    } else unhideHome(last.id)
    remember(past.slice(0, -1))
  }
  const total = p && knownInitial(p)
  const kept = past.filter(Boolean).length
  return (
    <Sheet
      title={l('一套一套看', '1件ずつ見る', 'One at a time')}
      close={close}
      foot={
        <>
          <Button
            mode="soft"
            icon="arrow-undo-outline"
            label={l('退回', '戻る', 'Back')}
            disabled={!past.length}
            action={undo}
          />
          <Button
            wide
            mode="soft"
            icon="close"
            label={l('跳过', 'スキップ', 'Skip')}
            disabled={!p}
            action={() => decide(false)}
          />
          <Button
            wide
            mode="accent"
            icon="heart-outline"
            label={l('收藏', '保存', 'Save')}
            disabled={!p}
            action={() => decide(true)}
          />
        </>
      }
    >
      <Text style={[ui.muted, { textAlign: 'center' }]}>
        {p
          ? past.length + 1 + ' / ' + queue.length
          : l(
              '看完了，收藏了 ' + kept + ' 套',
              '終わりです。' + kept + '件を保存',
              'All done. ' + kept + ' saved',
            )}
      </Text>
      {p ? (
        <AnimatedView
          {...drag.panHandlers}
          style={[
            s.deck,
            {
              transform: [
                { translateX: x },
                { rotate: x.interpolate({ inputRange: [-500, 500], outputRange: ['-16deg', '16deg'] }) },
              ],
            },
          ]}
        >
          <View style={s.deckPhoto}>
            <NativeAtlasPhoto p={p} large />
            <Animated.Text
              style={[
                s.stamp,
                {
                  left: 16,
                  color: green,
                  opacity: x.interpolate({
                    inputRange: [20, 90],
                    outputRange: [0, 1],
                    extrapolate: 'clamp',
                  }),
                },
              ]}
            >
              {l('收藏', '保存', 'Save')}
            </Animated.Text>
            <Animated.Text
              style={[
                s.stamp,
                {
                  right: 16,
                  color: muted,
                  opacity: x.interpolate({
                    inputRange: [-90, -20],
                    outputRange: [1, 0],
                    extrapolate: 'clamp',
                  }),
                },
              ]}
            >
              {l('跳过', 'スキップ', 'Skip')}
            </Animated.Text>
          </View>
          <View style={s.deckText}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                close()
                open(p)
              }}
            >
              <Text style={ui.h2}>{p.title} ›</Text>
            </Pressable>
            <Text style={ui.text}>
              <Text style={ui.h3}>{yen(p.monthly)}</Text> / {l('月', '月', 'mo')} ·{' '}
              {l('入住 ', '初期 ', 'Move-in ')}
              {total === undefined ? l('待确认', '未確認', 'pending') : yen(total)}
            </Text>
            <Text style={ui.muted}>
              {p.trip ? tripText(p.trip, lang) + ' · ' : ''}
              {p.layout} · {p.sizeSqm} m²
            </Text>
            <StatusPills p={p} />
          </View>
        </AnimatedView>
      ) : (
        <Button
          label={l('去看收藏', '保存した物件へ', 'See saved homes')}
          action={() => {
            close()
            navigate({ tab: 'me', sub: 'favorites' })
          }}
        />
      )}
    </Sheet>
  )
}
/** Saved searches and where alerts go. */
export function Alerts() {
  const { lang, api, refresh, toast, navigate } = useApp()
  const l = pick(lang)
  const list = useLoad('searches', (a) => a.searches())
  const way = useLoad('alert-channel', (a) => a.get<AlertWay>('/me/alert-channel'))
  const { run, busy } = useWork()
  const [linking, link] = useState<AlertWay['line']>()
  if (!list.data || !way.data) return <Wait {...(list.error ? list : way)} />
  const names: Record<string, string> = {
    app: l('站内消息', 'アプリ内', 'In app'),
    email: l('邮件', 'メール', 'Email'),
    line: 'LINE',
  }
  return (
    <>
      <Text style={ui.h2}>{l('留意中的条件', '通知中の条件', 'Watched searches')}</Text>
      {!list.data.length && (
        <View style={ui.box}>
          <Text style={ui.text}>
            {l(
              '在找房页点「有新房告诉我」，就会出现在这里。',
              '検索画面の「新着を通知」で追加できます。',
              'Tap “Tell me about new homes” on the search page.',
            )}
          </Text>
          <Button
            label={l('去找房', '物件を探す', 'Find homes')}
            action={() => navigate({ tab: 'rentals' })}
          />
        </View>
      )}
      {list.data.map((x) => (
        <View key={x.id} style={ui.box}>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigate({ tab: 'rentals', query: x.query })}
            style={ui.tight}
          >
            <Text style={ui.h3}>{x.name} ›</Text>
            <Text style={ui.muted}>
              {l('现在 ' + x.total + ' 套', '現在' + x.total + '件', x.total + ' now')}
              {x.fresh > 0 && ' · ' + l(x.fresh + ' 套新的', '新着' + x.fresh + '件', x.fresh + ' new')}
            </Text>
          </Pressable>
          <View style={ui.row}>
            {frequencies.map((f) => (
              <Chip
                key={f}
                label={frequencyText(f, lang)}
                selected={x.frequency === f}
                disabled={busy}
                action={() =>
                  void run(async () => {
                    await api.editSearch(x.id, { frequency: f })
                    refresh()
                  })
                }
              />
            ))}
          </View>
          <Button
            mode="link"
            icon="trash-outline"
            label={l('删除', '削除', 'Delete')}
            disabled={busy}
            action={() =>
              void run(async () => {
                await api.removeSearch(x.id)
                saveDevice((d) => ({ searches: d.searches.filter((y) => y.query !== x.query) }))
                refresh()
              })
            }
          />
        </View>
      ))}
      <Text style={ui.h2}>{l('提醒发到哪里', '通知の受け取り先', 'Where alerts go')}</Text>
      <View style={ui.row}>
        {alertChannels.map((c) => {
          const open = way.data!.available.includes(c)
          const ready = open && (c !== 'email' || way.data!.hasEmail)
          return (
            <Chip
              key={c}
              label={names[c]!}
              note={
                ready
                  ? undefined
                  : open
                    ? l('先用邮箱登录', 'メールでログイン後', 'Sign in with an email first')
                    : l('还没接通', '準備中', 'Not connected yet')
              }
              selected={way.data!.channel === c}
              disabled={busy || !ready}
              action={() =>
                void run(async () => {
                  if (c === 'line' && !way.data!.line.linked) {
                    link((await api.send<AlertWay>('/me/line', 'POST', {})).line)
                    return
                  }
                  await api.send('/me/alert-channel', 'PUT', { channel: c })
                  refresh()
                  toast(l('改好了', '変更しました', 'Updated'))
                })
              }
            />
          )
        })}
      </View>
      {way.data.line.linked && (
        <Button
          mode="link"
          label={l('解除 LINE 绑定', 'LINE連携を解除', 'Disconnect LINE')}
          disabled={busy}
          action={() =>
            void run(async () => {
              await api.send('/me/line', 'DELETE')
              refresh()
              toast(l('已解除 LINE，改回站内消息', 'LINE連携を解除しました', 'LINE disconnected'))
            })
          }
        />
      )}
      {linking?.code && linking.addUrl && (
        <Sheet title={l('绑定 LINE', 'LINEと連携', 'Connect LINE')} close={() => link(undefined)}>
          <Button
            label={l('加住晴为 LINE 好友', '住晴を友だち追加', 'Add Iesora on LINE')}
            action={() => void Linking.openURL(linking.addUrl!)}
          />
          <Text style={ui.text}>
            {l(
              '把这串字发给它，15 分钟内有效',
              'このコードを15分以内に送信',
              'Send it this code within 15 minutes',
            )}
          </Text>
          <Text selectable style={[ui.h1, { letterSpacing: 4 }]}>
            {linking.code}
          </Text>
          <Button
            mode="soft"
            label={l('我发好了', '送信しました', 'I sent it')}
            disabled={busy}
            action={() =>
              void run(async () => {
                const now = await api.get<AlertWay>('/me/alert-channel')
                if (!now.line.linked)
                  return toast(
                    l(
                      '还没收到，发出后等几秒再点',
                      'まだ届いていません。数秒後にもう一度',
                      'Not received yet. Try again in a few seconds',
                    ),
                  )
                link(undefined)
                refresh()
                toast(l('绑定好了', '連携しました', 'Connected'))
              })
            }
          />
        </Sheet>
      )}
    </>
  )
}
const s = StyleSheet.create({
  tool: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: '#c2dcd6',
    borderRadius: 18,
    paddingHorizontal: 12,
    minHeight: 36,
    flexShrink: 1,
  },
  toolText: { color: green, fontSize: 12.5, fontWeight: '600', flexShrink: 1 },
  deck: {
    borderWidth: 1,
    borderColor: line,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: 'white',
  },
  deckPhoto: { width: '100%', aspectRatio: 1.12 },
  deckText: { padding: 16, gap: 8 },
  stamp: {
    position: 'absolute',
    top: 16,
    fontSize: 20,
    fontWeight: '800',
    backgroundColor: '#fffffff0',
    borderRadius: 10,
    overflow: 'hidden',
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
})
