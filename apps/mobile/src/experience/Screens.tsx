import { useState, useRef, useSyncExternalStore } from 'react'
import { type ScrollView as Scroller } from 'react-native'
import { dateOnly, jstDate, pick, tokyoTime, yen, type Property } from '@iesora/shared'
import { agents, sampleHome, sampleCosts, samples } from '../../../web/src/experience/catalog'
import { View, Text, Pressable, ScrollView, TextInput } from '../native'
import { Button, Chip, Ionicons, Pair, Sheet, ui, useApp } from '../base'
import { DateEntry, timeRange } from '../Common'
import { Booking, Costs } from '../Detail'
import { NativeAtlasPhoto } from '../NativeAtlasPhoto'
import { readDevice, saveDevice, useDevice } from '../device'
import { history } from './store'

export const useHistory = () => useSyncExternalStore(history.subscribe, history.read, history.read)

function HouseLine({ p, sub, press }: { p: Property; sub?: string; press?: () => void }) {
  const { open, lang } = useApp()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={press ?? (() => open(p))}
      style={[ui.row, { flexWrap: 'nowrap', gap: 13, paddingVertical: 5 }]}
    >
      <View style={{ width: 75, height: 66, borderRadius: 14, overflow: 'hidden' }}>
        <NativeAtlasPhoto p={p} tiny />
      </View>
      <View style={[ui.flex, { gap: 3 }]}>
        <Text style={ui.label} numberOfLines={1}>
          {p.title}
        </Text>
        <Text style={[ui.label, { color: '--link' }]}>
          {yen(p.monthly)} {pick(lang)('/ 月', '/ 月', '/ mo')} · {p.layout} · {p.sizeSqm} m²
        </Text>
        {sub && (
          <Text style={ui.muted} numberOfLines={1}>
            {sub}
          </Text>
        )}
      </View>
      <Ionicons name="chevron-forward" size={16} color="--muted" />
    </Pressable>
  )
}
function Empty({ title }: { title: string }) {
  const { navigate, lang } = useApp()
  return (
    <View style={[ui.stack, { paddingVertical: 26, alignItems: 'center' }]}>
      <Ionicons color="--link" name="sunny-outline" size={44} />
      <Text style={ui.h3}>{title}</Text>
      <Button
        label={pick(lang)('去看推荐好房', 'おすすめ物件へ', 'Browse recommendations')}
        action={() => navigate({ tab: 'home' })}
      />
    </View>
  )
}

export function Application({ p, close }: { p: Property; close: () => void }) {
  const { t, lang, navigate } = useApp(),
    l = pick(lang)
  const [date, setDate] = useState(() => jstDate(new Date(Date.now() + 28 * 86400000)))
  const [people, setPeople] = useState(1)
  const [review, check] = useState(false)
  const [fees, show] = useState(false)
  const data = useHistory(),
    bill = sampleCosts(p.id)
  const existing = data.requests.some((x) => x.home === p.id)
  const records = () => {
    close()
    navigate({ tab: 'me', sub: 'applications' })
  }
  return (
    <Sheet title={review ? l('最后核对', '最終確認', 'Final review') : t('leaseApply')} close={close}>
      <Text style={ui.h3}>{p.title}</Text>
      <Text style={ui.note}>
        {l(
          '体验申请只记在本机，不会发给中介，也不保留房源。',
          '端末内のデモです。送信や部屋の確保は行いません。',
          'Saved here as a demo. No application is sent and no home is held.',
        )}
      </Text>
      <Pair label={t('monthly')} value={yen(p.monthly)} bold />
      <Pair label={t(bill.unconfirmed.length ? 'partial' : 'initial')} value={yen(bill.total)} bold />
      <Button
        mode="soft"
        label={fees ? l('收起费用', '明細を閉じる', 'Hide costs') : t('viewCosts')}
        action={() => show(!fees)}
      />
      {fees && <Costs value={bill} />}
      {existing ? (
        <>
          <Text style={ui.text}>
            {l(
              '这套房已有一份体验申请。',
              'この物件は申込済みです。',
              'A demo application already exists.',
            )}
          </Text>
          <Button label={l('查看申请', '申込を確認', 'View application')} action={records} />
        </>
      ) : review ? (
        <>
          <Pair label={t('agent')} value={p.agent.company} />
          <Pair label={t('moveIn')} value={date} />
          <Pair label={t('occupants')} value={String(people)} />
          <Button
            label={l('返回修改', '修正する', 'Edit details')}
            mode="link"
            action={() => check(false)}
          />
          <Button
            label={l('确认提交体验申请', 'デモ申込を確定', 'Confirm demo application')}
            mode="accent"
            action={() => {
              history.apply(p.id, date, people)
              records()
            }}
          />
        </>
      ) : (
        <>
          <DateEntry label={t('moveIn')} value={date} onChange={setDate} />
          <Text style={ui.label}>{t('occupants')}</Text>
          <View style={ui.row}>
            {[1, 2, 3, 4].map((n) => (
              <Chip key={n} label={String(n)} selected={people === n} action={() => setPeople(n)} />
            ))}
          </View>
          <Button
            label={l('下一步，核对资料', '入力内容を確認', 'Review details')}
            disabled={!dateOnly.safeParse(date).success || date < jstDate()}
            action={() => check(true)}
          />
        </>
      )}
    </Sheet>
  )
}

export function Conversations() {
  const { lang, navigate } = useApp(),
    l = pick(lang)
  const { chats } = useHistory()
  return (
    <>
      <Text style={ui.h1}>{l('消息', 'メッセージ', 'Messages')}</Text>
      <Text style={ui.muted}>
        {l(
          '示例中介自动回复，对话仅保存在此设备。',
          '端末内に保存される自動返信のデモです。',
          'Example replies. Conversations stay on this device.',
        )}
      </Text>
      {chats.length === 0 && (
        <Empty
          title={l('从喜欢的房源发起咨询', '気になる物件に問い合わせる', 'Ask about a home you like')}
        />
      )}
      {chats.map((x) => {
        const p = sampleHome(x.home)!,
          last = x.notes[x.notes.length - 1]!
        return (
          <View key={p.id} style={[ui.line, ui.tight]}>
            <View style={ui.between}>
              <Text style={ui.label}>{p.agent.company}</Text>
              <Text style={ui.muted}>{tokyoTime(new Date(last.at).toISOString()).slice(5, 16)}</Text>
            </View>
            <HouseLine p={p} sub={last.body} press={() => navigate({ tab: 'messages', id: p.id })} />
          </View>
        )
      })}
    </>
  )
}

export function Chat({ p }: { p: Property }) {
  const { lang, t, navigate } = useApp(),
    l = pick(lang)
  const thread = useHistory().chats.find((x) => x.home === p.id)
  const [draft, type] = useState(''),
    [dialog, show] = useState<'fees' | 'view' | 'apply'>()
  const list = useRef<Scroller>(null)
  const exit = () => show(undefined)
  const send = (v: string) => {
    if (!v.trim()) return
    history.openChat(p.id, v)
    type('')
  }
  return (
    <View style={ui.flex}>
      <View style={[ui.between, { paddingHorizontal: 14, paddingVertical: 5 }]}>
        <Button
          mode="link"
          icon="chevron-back"
          label={l('消息', '一覧', 'Chats')}
          action={() => navigate({ tab: 'messages' })}
        />
        <Text style={ui.h3}>{p.agent.company}</Text>
        <Text style={[ui.muted, { color: '--link' }]}>{l('模拟对话', 'デモ', 'Demo chat')}</Text>
      </View>
      <View style={{ paddingHorizontal: 17, paddingBottom: 9 }}>
        <HouseLine p={p} />
      </View>
      <ScrollView
        ref={list}
        keyboardShouldPersistTaps="handled"
        style={[ui.flex, { backgroundColor: '--paper' }]}
        contentContainerStyle={{ padding: 16, gap: 13 }}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
      >
        <Text style={[ui.muted, { textAlign: 'center' }]}>
          {l(
            '自动回复仅供体验，请勿填写真实联系方式。',
            '自動応答のデモです。個人情報は入力しないでください。',
            'Automated demo. Leave out personal details.',
          )}
        </Text>
        {thread?.notes.map((n, i) => {
          const mine = n.author === 'me'
          return (
            <View key={i} style={{ maxWidth: '85%', alignSelf: mine ? 'flex-end' : 'flex-start', gap: 4 }}>
              <View
                style={{
                  paddingVertical: 12,
                  paddingHorizontal: 15,
                  backgroundColor: mine ? '--link' : '--panel',
                  borderRadius: 18,
                  ...(mine ? { borderBottomRightRadius: 4 } : { borderBottomLeftRadius: 4 }),
                }}
              >
                <Text selectable style={[ui.text, { color: mine ? '--panel' : '--ink' }]}>
                  {n.body}
                </Text>
              </View>
              <Text style={[ui.muted, { fontSize: 11, textAlign: mine ? 'right' : 'left' }]}>
                {tokyoTime(new Date(n.at).toISOString()).slice(5, 16)}
              </Text>
            </View>
          )
        })}
        <View style={ui.row}>
          <Chip
            label={l('到车站多远？', '駅までの距離は？', 'Walk to station?')}
            action={() => send(l('到车站多远？', '駅までの距離は？', 'Walk to station?'))}
          />
          <Chip
            label={l('入住要多少钱？', '初期費用は？', 'Move-in cost?')}
            action={() => send(l('入住要多少钱？', '初期費用は？', 'Move-in cost?'))}
          />
        </View>
      </ScrollView>
      <View style={[ui.tight, { paddingHorizontal: 14, paddingBottom: 12, paddingTop: 9 }]}>
        <View style={[ui.row, { gap: 7 }]}>
          <Chip label={t('viewCosts')} action={() => show('fees')} />
          <Chip label={t('reserve')} action={() => show('view')} />
          <Chip label={t('leaseApply')} action={() => show('apply')} />
        </View>
        <View style={[ui.row, { flexWrap: 'nowrap' }]}>
          <TextInput
            accessibilityLabel={t('question')}
            style={[ui.field, ui.flex, { maxHeight: 108 }]}
            value={draft}
            onChangeText={type}
            multiline
            maxLength={2000}
            placeholder={l('输入想问的问题', 'メッセージを入力', 'Ask a question')}
          />
          <Button icon="arrow-up" label={t('send')} disabled={!draft.trim()} action={() => send(draft)} />
        </View>
      </View>
      {dialog === 'view' && <Booking p={p} close={exit} ask={false} />}
      {dialog === 'fees' && (
        <Sheet title={t('fees')} close={exit}>
          <Text style={ui.note}>{t('readOnly')}</Text>
          <Costs value={sampleCosts(p.id)} />
        </Sheet>
      )}
      {dialog === 'apply' && <Application p={p} close={exit} />}
    </View>
  )
}
type Action = { title: string; perform: () => void }
export function Personal({ looks, language }: { looks: () => void; language: () => void }) {
  const { lang, t, navigate, route } = useApp(),
    l = pick(lang)
  const { saved, chats, tours, requests } = useHistory()
  const [action, confirm] = useState<Action>()
  const { seen } = useDevice()
  const section = route.sub
  const go = (sub?: string) => navigate({ tab: 'me', sub })
  const tourLabel = l('我的预约', '見学予約', 'Viewings'),
    applyLabel = l('租房申请', '入居申込', 'Applications')
  const back = (
    <Button
      icon="chevron-back"
      mode="link"
      label={l('我的', 'マイページ', 'My page')}
      action={() => go()}
    />
  )
  const ask = (title: string, perform: () => void) => confirm({ title, perform })
  const modal = action && (
    <Sheet title={action.title} close={() => confirm(undefined)}>
      <Text style={ui.note}>
        {l(
          '只影响这台设备上的体验记录。',
          'この端末のデモだけに反映されます。',
          'Only the demo on this device is affected.',
        )}
      </Text>
      <Button mode="soft" label={t('cancel')} action={() => confirm(undefined)} />
      <Button
        label={t('confirm')}
        action={() => {
          action.perform()
          confirm(undefined)
        }}
      />
    </Sheet>
  )
  if (section === 'agents') {
    const agent = agents.find((a) => a.id === route.id)
    return (
      <>
        {back}
        <Text style={ui.h1}>{agent?.company}</Text>
        <Text style={ui.muted}>
          {l('示例中介 · 体验房源', '架空の会社・サンプル物件', 'Sample agent and listings')}
        </Text>
        {samples()
          .homes.filter((x) => x.agent.id === agent?.id)
          .slice(0, 10)
          .map((p) => (
            <HouseLine p={p} key={p.id} />
          ))}
      </>
    )
  }
  if (section === 'viewings')
    return (
      <>
        {back}
        <Text style={ui.h1}>{tourLabel}</Text>
        {tours.length === 0 && <Empty title={l('还没有预约', '予約はありません', 'No viewings yet')} />}
        {tours.map((x) => (
          <View key={x.id} style={ui.box}>
            <HouseLine p={sampleHome(x.home)!} />
            <Text style={ui.label}>
              {t(x.mode)} · {t(x.channel)} · {l('本机模拟', 'デモ', 'Demo')}
            </Text>
            {x.times.map((slot) => (
              <Text style={ui.text} key={slot.startAt}>
                {timeRange(slot)}
              </Text>
            ))}
            <Button
              mode="link"
              label={l('取消预约', '予約をキャンセル', 'Cancel viewing')}
              action={() =>
                ask(l('取消这次预约？', '予約を取り消しますか？', 'Cancel this viewing?'), () =>
                  history.cancelTour(x.id),
                )
              }
            />
          </View>
        ))}
        {modal}
      </>
    )
  if (section === 'applications')
    return (
      <>
        {back}
        <Text style={ui.h1}>{applyLabel}</Text>
        {requests.length === 0 && (
          <Empty title={l('还没有申请', '申込はありません', 'No applications yet')} />
        )}
        {requests.map((x) => (
          <View key={x.id} style={ui.box}>
            <HouseLine p={sampleHome(x.home)!} />
            <Text style={ui.label}>
              {l(
                '本机已记录，未发送，未留房',
                '端末にのみ保存。送信・確保なし',
                'Saved here. Not sent or held.',
              )}
            </Text>
            <Pair label={t('monthly')} value={yen(x.monthly)} />
            <Pair label={t(x.partial ? 'partial' : 'initial')} value={yen(x.initial)} />
            <Pair label={t('moveIn')} value={x.date} />
            <Pair label={t('occupants')} value={String(x.people)} />
            <Button
              mode="link"
              label={l('撤回申请', '申込を取り消す', 'Withdraw')}
              action={() =>
                ask(l('撤回这份申请？', '申込を取り消しますか？', 'Withdraw application?'), () =>
                  history.withdraw(x.id),
                )
              }
            />
          </View>
        ))}
        {modal}
      </>
    )
  const items = [
    ['favorites', 'heart-outline', l('收藏房源', 'お気に入り', 'Favorites'), saved.length],
    ['history', 'time-outline', l('最近浏览', '閲覧履歴', 'Recently viewed'), seen.length],
    ['messages', 'chatbubbles-outline', l('我的咨询', '問い合わせ', 'Conversations'), chats.length],
    ['viewings', 'calendar-outline', tourLabel, tours.length],
    ['applications', 'document-text-outline', applyLabel, requests.length],
  ] as const
  const featured = saved[0] && sampleHome(saved[0])
  return (
    <>
      <View style={[ui.between, { paddingTop: 9 }]}>
        <Text style={ui.h1}>{l('我的找房', '部屋探し', 'My search')}</Text>
        <Button
          mode="link"
          icon="color-palette-outline"
          label={l('外观', '着せ替え', 'Style')}
          action={looks}
        />
      </View>
      <Text style={ui.muted}>
        {l(
          '住晴体验版 · 示例房源与记录仅在本机',
          '住晴デモ · サンプルと端末内の記録',
          'Iesora demo · Sample homes and local records',
        )}
      </Text>
      {featured && (
        <View style={ui.box}>
          <HouseLine p={featured} />
          <Button
            icon="map-outline"
            mode="soft"
            label={l('在地图上看全部收藏', '地図でお気に入りを見る', 'Map all favorites')}
            action={() => navigate({ tab: 'map', sub: 'saved' })}
          />
        </View>
      )}
      <View style={ui.tight}>
        {items.map(([id, icon, label, count]) => (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => (id === 'messages' ? navigate({ tab: 'messages' }) : go(id))}
            style={[ui.row, ui.line, { minHeight: 51, paddingBottom: 8 }]}
          >
            <Ionicons name={icon} color="--link" size={21} />
            <Text style={[ui.text, ui.flex]}>{label}</Text>
            <Text style={ui.label}>{count}</Text>
            <Ionicons name="chevron-forward" size={16} color="--muted" />
          </Pressable>
        ))}
      </View>
      <View style={ui.between}>
        <Button mode="link" icon="language-outline" label={t('lang')} action={language} />
        <Button
          mode="link"
          label={l('清除体验记录', 'デモをリセット', 'Clear records')}
          action={() =>
            ask(l('清除本机体验记录？', '端末の記録を削除しますか？', 'Clear local records?'), () => {
              history.clear()
              const { language, theme, look } = readDevice()
              saveDevice({
                seen: [],
                searches: [],
                hidden: {},
                notes: {},
                pins: [],
                discovery: undefined,
                spotlight: undefined,
                compare: [],
                profile: undefined,
                language,
                theme,
                look,
              })
            })
          }
        />
      </View>
      {modal}
    </>
  )
}
