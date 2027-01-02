import { useState, type ComponentProps } from 'react'
import { Image, StyleSheet } from 'react-native'
import { useApp, useLoad, Button, Ionicons, ui, Wait } from './base'
import { Pressable, Text, View, ScrollView } from './native'
import { ActionIcon } from './Discovery'
import { NativeAtlasPhoto } from './NativeAtlasPhoto'
import { pick, upcoming, yen, type PersonalJourney } from '@iesora/shared'

type Props = { disconnect?: () => void; language: () => void; looks: () => void }
const empty: PersonalJourney = { applications: [], viewings: [], inquiries: [] }
export function Dashboard({ language, looks, disconnect }: Props) {
  const { user, lang, t, api, login, navigate, open, signOut } = useApp()
  const l = pick(lang),
    student = user?.role === 'student'
  const info = useLoad('dashboard-' + user?.id, async (a) =>
    student ? Promise.all([a.personalJourney(), a.favorites()]) : ([empty, []] as const),
  )
  const [journey, liked] = info.data ?? [empty, []]
  const { event, applications, viewings } = upcoming(journey, lang)
  const [more, expand] = useState(false)
  const move = (sub: string, id?: string) => navigate({ tab: 'me', sub, id })
  const group = (icon: ComponentProps<typeof Ionicons>['name'], label: string, action: () => void) => (
    <Pressable accessibilityRole="button" onPress={action} style={s.row}>
      <Ionicons name={icon} color="--link" size={20} />
      <Text style={[ui.text, ui.flex]}>{label}</Text>
      <Ionicons color="--muted" name="chevron-forward" size={16} />
    </Pressable>
  )
  return (
    <>
      <View style={s.head}>
        <Pressable
          onPress={() => (user ? move('profile') : login())}
          accessibilityRole="button"
          style={[s.name, ui.flex]}
        >
          {user?.avatarUrl ? (
            <Image source={{ uri: api.asset(user.avatarUrl) }} style={s.avatar} />
          ) : (
            <View style={s.avatar}>
              <Text style={[ui.h2, { color: '--link' }]}>{user?.nickname.slice(0, 1) ?? '晴'}</Text>
            </View>
          )}
          <View style={ui.flex}>
            <Text style={ui.h2} numberOfLines={1}>
              {user?.nickname ?? t('login')}
            </Text>
            <Text style={ui.muted}>
              {user ? t('profile') : l('同步收藏与进度', '端末間で同期', 'Sync saved homes')}
            </Text>
          </View>
        </Pressable>
        {user && (
          <ActionIcon icon="settings-outline" label={t('settings')} action={() => move('settings')} />
        )}
      </View>
      {student && (
        <View style={s.counters}>
          {(
            [
              ['favorites', liked.length, l('收藏', '保存', 'Saved')],
              ['viewings', viewings, l('预约', '内見', 'Visits')],
              ['leases', applications, l('申请中', '申込中', 'Applying')],
            ] as const
          ).map(([sub, n, label]) => (
            <Pressable key={sub} accessibilityRole="button" onPress={() => move(sub)} style={s.count}>
              <Text style={s.number}>{info.data ? n : '–'}</Text>
              <Text style={ui.muted}>{label}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {info.error && <Wait {...info} />}
      {event && (
        <View style={s.next}>
          <Text style={s.when}>{event.title}</Text>
          <Text style={s.where}>{event.property.title}</Text>
          <View style={ui.row}>
            <Button
              label={l('查看进度', '状況を確認', 'Details')}
              mode="soft"
              action={() => move(event.section, event.id)}
            />
            {event.section === 'viewings' && (
              <ActionIcon
                icon="location-outline"
                label={l('位置', '位置', 'Locate')}
                action={() => navigate({ tab: 'map', sub: 'event', id: event.property.id })}
              />
            )}
            {event.thread && (
              <ActionIcon
                icon="chatbubble-outline"
                label={l('联系中介', '連絡', 'Chat')}
                action={() => navigate({ tab: 'messages', id: event.thread })}
              />
            )}
          </View>
        </View>
      )}
      {(student || !user) && (
        <View style={ui.tight}>
          <View style={ui.between}>
            <Text style={ui.h3}>{t('favorites')}</Text>
            <Button
              label={l('全部', 'すべて', 'All')}
              icon="arrow-forward"
              mode="link"
              action={() => (user ? move('favorites') : login())}
            />
          </View>
          {liked.length ? (
            <ScrollView
              horizontal
              contentContainerStyle={{ gap: 12 }}
              showsHorizontalScrollIndicator={false}
            >
              {liked.slice(0, 6).map((p) => (
                <Pressable key={p.id} onPress={() => open(p)} accessibilityRole="button" style={s.mini}>
                  <View style={s.photo}>
                    <NativeAtlasPhoto p={p} />
                  </View>
                  <Text style={ui.label} numberOfLines={1}>
                    {p.title}
                  </Text>
                  <Text style={ui.muted}>{yen(p.monthly)}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <View style={s.wish}>
              <Text style={ui.muted}>
                {l(
                  '点房源照片上的爱心，就能在这里和地图上找到它。',
                  '写真のハートで保存すると地図にも表示されます。',
                  'Save a home to see it here and on your map.',
                )}
              </Text>
              <Button mode="link" label={t('browse')} action={() => navigate({ tab: 'home' })} />
            </View>
          )}
        </View>
      )}
      <View>
        {student && group('chatbox-ellipses-outline', t('inquiries'), () => move('inquiries'))}
        {student && group('calendar-outline', t('viewings'), () => move('viewings'))}
        {student &&
          group('document-text-outline', l('申请与签约', '申込・契約', 'Applications & leases'), () =>
            move('leases'),
          )}
        {group('time-outline', l('浏览记录', '閲覧履歴', 'Recently viewed'), () => move('history'))}
        {group('options-outline', l('找房偏好', '検索条件', 'Home preferences'), () =>
          navigate({ tab: 'home', sub: 'preferences' }),
        )}
        {group('school-outline', l('校园找房', '学校から探す', 'Campus search'), () =>
          navigate({ tab: 'schools' }),
        )}
        {group('book-outline', t('news'), () => navigate({ tab: 'home', sub: 'guides' }))}
        {user && group('notifications-outline', t('notifications'), () => move('notifications'))}
        {user &&
          group(
            'ellipsis-horizontal-circle-outline',
            more
              ? l('收起服务', '閉じる', 'Show less')
              : l('更多服务', 'その他のサービス', 'More services'),
            () => expand(!more),
          )}
        {user && more && (
          <>
            {student && group('notifications-circle-outline', t('searches'), () => move('searches'))}
            {student && group('list-outline', t('prepare'), () => move('prepare'))}
            {student && group('people-outline', t('roommates'), () => move('roommates'))}
            {student && group('briefcase-outline', t('agents'), () => move('agents'))}
            {student && group('storefront-outline', t('agentApply'), () => move('agentApply'))}
            {group('flag-outline', t('reports'), () => move('reports'))}
          </>
        )}
        {group('language-outline', t('lang'), language)}
        {group('color-palette-outline', l('外观', 'テーマ', 'Appearance'), looks)}
        {user && group('log-out-outline', t('logout'), signOut)}
        {disconnect &&
          group('unlink-outline', l('断开内测连接', 'テスト接続を解除', 'Disconnect from Mac'), () => {
            if (user) void api.post('/auth/logout').catch(() => {})
            disconnect()
          })}
      </View>
    </>
  )
}
const s = StyleSheet.create({
  head: { paddingTop: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '--tint',
  },
  counters: { flexDirection: 'row', paddingVertical: 3 },
  count: { flex: 1, alignItems: 'center', gap: 2 },
  number: { fontSize: 25, fontWeight: '800', color: '--ink', fontVariant: ['tabular-nums'] },
  next: { padding: 18, borderRadius: 20, backgroundColor: 'rgb(18,78,59)', gap: 11 },
  when: { fontSize: 16, fontWeight: '700', color: 'rgb(255,227,151)' },
  where: { fontSize: 21, fontWeight: '800', color: 'rgb(255,255,255)' },
  row: {
    flexDirection: 'row',
    gap: 13,
    alignItems: 'center',
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '--line',
  },
  mini: { width: 160, gap: 5 },
  photo: { height: 112, borderRadius: 14, overflow: 'hidden', marginBottom: 4 },
  wish: { backgroundColor: '--paper', padding: 15, borderRadius: 16, gap: 8, alignItems: 'flex-start' },
})
