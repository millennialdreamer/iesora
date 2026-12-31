import { useEffect, useState } from 'react'
import { Platform, Share } from 'react-native'
import { pick, rankShared, tokyoTime, yen, type Property } from '@iesora/shared'
import { Button, Chip, Field, Sheet, ui, useApp, useLoad, useWork, Wait } from './base'
import { Card } from './Browse'
import { useDevice } from './device'
import { Stars } from './HomeLife'
import { Text, View } from './native'
import { MAP } from './session'

const linkOf = (id: string) => MAP.replace(/\/+$/, '') + '/shared/' + id
/** Resolves to true when the link was copied rather than handed to the share sheet. */
async function sendLink(title: string, url: string) {
  if (Platform.OS === 'web') {
    await navigator.clipboard.writeText(url)
    return true
  }
  await Share.share({ title, message: title + '\n' + url })
  return false
}
function NewList({ homes, close }: { homes: Property[]; close: () => void }) {
  const { lang, api, toast, refresh } = useApp()
  const l = pick(lang)
  const { run, busy } = useWork()
  const [title, name] = useState(l('一起选房', '一緒に選ぶ物件', 'Homes to choose from'))
  const [chosen, choose] = useState(() => homes.slice(0, 20).map((p) => p.id))
  return (
    <Sheet
      title={l('发给家人一起选', '家族・友人と選ぶ', 'Choose together')}
      close={close}
      foot={
        <Button
          wide
          mode="accent"
          icon="share-outline"
          label={l('生成链接', 'リンクを作成', 'Create link')}
          disabled={busy || !chosen.length || !title.trim()}
          action={() =>
            void run(async () => {
              const { id } = await api.shareList(title.trim(), chosen)
              refresh()
              close()
              if (await sendLink(title, linkOf(id)))
                toast(l('链接已复制，发给家人就能打分', 'リンクをコピーしました', 'Link copied'))
            })
          }
        />
      }
    >
      <Text style={ui.muted}>
        {l(
          '对方不用注册，打开链接就能看房、打分、留言。看不到你的电话和邮箱。',
          '相手は登録不要です。リンクから閲覧・評価・コメントできます。連絡先は表示されません。',
          'No sign-up needed. They can view, rate and comment. Your contact details stay hidden.',
        )}
      </Text>
      <Field
        label={l('清单名字', 'リスト名', 'List name')}
        value={title}
        maxLength={60}
        onChangeText={name}
      />
      <View style={ui.row}>
        {homes.map((p) => (
          <Chip
            key={p.id}
            label={p.title}
            note={yen(p.monthly)}
            selected={chosen.includes(p.id)}
            action={() =>
              choose(
                chosen.includes(p.id) ? chosen.filter((x) => x !== p.id) : [...chosen, p.id].slice(0, 20),
              )
            }
          />
        ))}
      </View>
    </Sheet>
  )
}
function MyLists() {
  const { lang, api, toast, refresh, navigate } = useApp()
  const l = pick(lang)
  const lists = useLoad('lists', (a) => a.lists())
  const { run, busy } = useWork()
  return lists.data?.map((x) => (
    <View style={ui.box} key={x.id}>
      <Button
        mode="link"
        label={x.title + ' ›'}
        action={() => navigate({ tab: 'me', sub: 'shared', id: x.id })}
      />
      <Text style={ui.muted}>
        {l(
          x.homes + ' 套 · ' + x.people + ' 人打过分',
          x.homes + '件・' + x.people + '人が評価',
          x.homes + ' homes · ' + x.people + ' rated',
        )}
      </Text>
      <View style={ui.row}>
        <Button
          mode="soft"
          icon="share-outline"
          label={l('再发一次链接', 'リンクを送る', 'Send link')}
          action={() =>
            void run(async () => {
              if (await sendLink(x.title, linkOf(x.id)))
                toast(l('链接已复制', 'コピーしました', 'Link copied'))
            })
          }
        />
        <Button
          mode="soft"
          label={l('停止分享', '共有を停止', 'Stop sharing')}
          disabled={busy}
          action={() =>
            void run(async () => {
              await api.removeList(x.id)
              refresh()
              toast(l('链接已经失效', 'リンクを無効にしました', 'The link no longer works'))
            })
          }
        />
      </View>
    </View>
  ))
}
export function SavedHomes() {
  const { lang, t, navigate, open } = useApp()
  const l = pick(lang)
  const homes = useLoad('/me/favorites', (a) => a.favorites())
  const { notes } = useDevice()
  const [sharing, share] = useState(false)
  if (!homes.data) return <Wait {...homes} />
  return (
    <>
      {homes.data.length > 0 ? (
        <View style={ui.row}>
          <Button
            mode="soft"
            icon="map-outline"
            label={l('放在地图上看', '地図で見る', 'See on the map')}
            action={() => navigate({ tab: 'rentals', query: 'saved=1' })}
          />
          <Button
            mode="soft"
            icon="people-outline"
            label={l('发给家人一起选', '家族・友人と選ぶ', 'Choose together')}
            action={() => share(true)}
          />
        </View>
      ) : (
        <Text style={ui.note}>{t('none')}</Text>
      )}
      <MyLists />
      {homes.data.map((p) => {
        const n = notes[p.id]
        return (
          <View key={p.id} style={ui.tight}>
            <Card p={p} />
            {n && (n.stars > 0 || !!n.text) && (
              <View style={[ui.note, ui.tight]}>
                {n.stars > 0 && <Stars value={n.stars} label={l('我的打分', '自分の評価', 'My rating')} />}
                {!!n.text && (
                  <Text style={ui.text} onPress={() => open(p)}>
                    {n.text}
                  </Text>
                )}
              </View>
            )}
          </View>
        )
      })}
      {sharing && <NewList homes={homes.data} close={() => share(false)} />}
    </>
  )
}
/** The owner reads everyone's marks here and can add their own. Guests use the website link. */
export function SharedHomes({ id }: { id: string }) {
  const { lang, user, toast } = useApp()
  const l = pick(lang)
  const res = useLoad('shared/' + id, (a) => a.sharedList(id))
  const { api, refresh } = useApp()
  const { run, busy } = useWork()
  const [draft, write] = useState<Record<string, { stars: number; text: string }>>({})
  useEffect(() => {
    const timer = setInterval(refresh, 10000)
    return () => clearInterval(timer)
  }, [refresh])
  if (!res.data)
    return res.error ? (
      <Text style={ui.note}>
        {l('这份清单已经停止分享。', 'このリストは共有を終了しました。', 'This list is no longer shared.')}
      </Text>
    ) : (
      <Wait {...res} />
    )
  return (
    <>
      <Text style={ui.h1}>{res.data.title}</Text>
      {rankShared(res.data).map((item) => {
        const notes = res.data!.notes.filter((n) => n.propertyId === item.id)
        const mine = draft[item.id] ?? { stars: 0, text: '' }
        return (
          <View key={item.id} style={ui.box}>
            {item.property ? (
              <Card p={item.property} />
            ) : (
              <Text style={ui.label}>
                {item.title} · {l('已下架', '掲載終了', 'No longer listed')}
              </Text>
            )}
            <Text style={ui.label}>
              {item.average > 0
                ? '★ ' +
                  item.average.toFixed(1) +
                  ' · ' +
                  l(notes.length + ' 人', notes.length + '人', notes.length + ' rated')
                : l('还没人打分', 'まだ評価がありません', 'No ratings yet')}
            </Text>
            {notes.map((n) => (
              <View key={n.id} style={[ui.note, ui.tight]}>
                <View style={ui.between}>
                  <Text style={ui.label}>{n.author}</Text>
                  <Stars value={n.stars} label={n.author} />
                </View>
                {!!n.text && <Text style={ui.text}>{n.text}</Text>}
                <Text style={ui.muted}>{tokyoTime(n.updatedAt)}</Text>
              </View>
            ))}
            <Stars
              value={mine.stars}
              set={(stars) => write({ ...draft, [item.id]: { ...mine, stars } })}
              label={l('给这套打分', '評価する', 'Rate this home')}
            />
            {mine.stars > 0 && user && (
              <>
                <Field
                  label={l('留言（可不写）', 'コメント（任意）', 'Comment (optional)')}
                  maxLength={300}
                  value={mine.text}
                  onChangeText={(text) => write({ ...draft, [item.id]: { ...mine, text } })}
                />
                <Button
                  mode="accent"
                  label={l('提交', '送信', 'Submit')}
                  disabled={busy}
                  action={() =>
                    void run(async () => {
                      await api.rateHome(id, {
                        propertyId: item.id,
                        author: user.nickname.slice(0, 20),
                        authorKey: user.id,
                        stars: mine.stars,
                        text: mine.text.trim() || undefined,
                      })
                      write({ ...draft, [item.id]: { stars: 0, text: '' } })
                      refresh()
                      toast(l('记下了', '保存しました', 'Saved'))
                    })
                  }
                />
              </>
            )}
          </View>
        )
      })}
    </>
  )
}
