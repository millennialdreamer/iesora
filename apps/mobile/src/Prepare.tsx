import { useState } from 'react'
import { Linking } from 'react-native'
import {
  habitText,
  journey,
  papers,
  pick,
  roommateHabits,
  settleSource,
  settling,
  yen,
  type Application,
  type Habit,
  type Inquiry,
  type RoommateCard,
  type Viewing,
} from '@iesora/shared'
import { Button, Chip, color, Field, Ionicons, ui, useApp, useLoad, useWork, Wait } from './base'
import { Command } from './Common'
import { saveDevice, useDevice } from './device'
import { Pressable, Text, View } from './native'

function Tick({
  on,
  set,
  title,
  hint,
  side,
}: {
  on: boolean
  set: () => void
  title: string
  hint: string
  side?: string
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      onPress={set}
      style={[ui.line, { flexDirection: 'row', gap: 11, alignItems: 'flex-start' }]}
    >
      <Ionicons
        name={on ? 'checkmark-circle' : 'ellipse-outline'}
        size={23}
        color={on ? color.orange : color.muted}
      />
      <View style={ui.flex}>
        <Text style={ui.label}>{title}</Text>
        <Text style={ui.muted}>{hint}</Text>
      </View>
      {side && <Text style={[ui.muted, { color: color.deep, fontWeight: '600' }]}>{side}</Text>}
    </Pressable>
  )
}
export function JourneyLine() {
  const { lang } = useApp()
  const all = useLoad('journey', async (a) => {
    const [inquiries, viewings, applications] = await Promise.all([
      a.all<Inquiry>('/me/inquiries'),
      a.all<Viewing>('/me/viewings'),
      a.all<Application>('/me/applications'),
    ])
    return {
      inquiries,
      viewings,
      applications: applications.map((x) => ({ status: x.status, contractStatus: x.contract?.status })),
    }
  })
  if (!all.data) return null
  return (
    <View style={[ui.box, { gap: 10 }]}>
      <Text style={ui.h3}>{pick(lang)('走到哪一步了', '現在の進み具合', 'Where you are')}</Text>
      {journey(all.data, lang).map((s) => {
        const now = s.state === 'now'
        return (
          <View key={s.key} style={{ flexDirection: 'row', gap: 10 }}>
            <Ionicons
              name={s.state === 'done' ? 'checkmark-circle' : now ? 'radio-button-on' : 'ellipse-outline'}
              size={20}
              color={s.state === 'done' || now ? color.orange : color.muted}
            />
            <View style={ui.flex}>
              <View style={ui.between}>
                <Text style={now ? ui.h3 : ui.label}>{s.title}</Text>
                <Text style={ui.muted}>{s.time}</Text>
              </View>
              {now && <Text style={ui.muted}>{s.who}</Text>}
            </View>
          </View>
        )
      })}
    </View>
  )
}
export function Prepare() {
  const { lang } = useApp()
  const l = pick(lang)
  const device = useDevice()
  const abroad = device.steps.abroad ?? false
  const list = papers(abroad, lang)
  const [date, enter] = useState(device.moveIn ?? '')
  const flip = (k: 'papers' | 'steps', key: string) =>
    saveDevice((d) => ({ [k]: { ...d[k], [key]: !d[k][key] } }))
  const ready = list.filter((p) => device.papers[p.key]).length
  const day = /^\d{4}-\d\d-\d\d$/.test(date) && Date.parse(date) ? date : undefined
  return (
    <>
      <View style={ui.between}>
        <Text style={ui.h2}>{l('申请要用的资料', '申込みに必要な書類', 'Papers for applying')}</Text>
        <Text style={ui.h3}>
          {ready} / {list.length}
        </Text>
      </View>
      <View style={ui.row}>
        <Chip
          label={l('我现在还在国外', '現在は海外にいます', 'I am still abroad')}
          selected={abroad}
          action={() => flip('steps', 'abroad')}
        />
      </View>
      {list.map((p) => (
        <Tick
          key={p.key}
          title={p.title}
          hint={p.hint}
          on={!!device.papers[p.key]}
          set={() => flip('papers', p.key)}
        />
      ))}
      <Text style={ui.h2}>{l('入住前后要办的事', '入居前後の手続き', 'Before and after moving in')}</Text>
      <Field
        label={l('入住日', '入居日', 'Move-in date')}
        placeholder="YYYY-MM-DD"
        maxLength={10}
        value={date}
        onChangeText={(v) => {
          enter(v)
          if (!v || /^\d{4}-\d\d-\d\d$/.test(v)) saveDevice({ moveIn: v })
        }}
      />
      {settling(day, lang).map((c) => {
        const on = !!device.steps[c.key]
        return (
          <Tick
            key={c.key}
            title={c.title}
            hint={c.hint}
            on={on}
            set={() => flip('steps', c.key)}
            side={
              c.due
                ? !on && c.left !== undefined && c.left < 0
                  ? l('已过 ' + -c.left + ' 天', -c.left + '日超過', -c.left + ' days late')
                  : l(
                      c.due.slice(5).replace('-', '月') + '日前',
                      c.due.slice(5).replace('-', '/') + 'まで',
                      'by ' + c.due.slice(5),
                    )
                : c.legal
                  ? l('法定 14 天内', '法定14日以内', 'Within 14 days by law')
                  : undefined
            }
          />
        )
      })}
      <Button
        mode="link"
        icon="open-outline"
        label={l(
          '住址登记的官方说明',
          '住居地の届出（出入国在留管理庁）',
          'Official page on registering your address',
        )}
        action={() => void Linking.openURL(settleSource)}
      />
    </>
  )
}
function Person({ c }: { c: RoommateCard }) {
  const { lang, api, refresh } = useApp()
  const l = pick(lang)
  const { run, busy } = useWork()
  const [text, write] = useState('')
  const answer = (accept: boolean) =>
    void run(async () => {
      await api.answerHello(c.id, accept)
      refresh()
    })
  return (
    <View style={ui.box}>
      <View style={ui.between}>
        <Text style={ui.h3}>{c.nickname}</Text>
        <Text style={ui.label}>
          {l(yen(c.budgetMax) + ' 以内', yen(c.budgetMax) + '以内', 'Up to ' + yen(c.budgetMax))}
        </Text>
      </View>
      <Text style={ui.text}>
        {c.area}
        {c.moveIn && ' · ' + l(c.moveIn + ' 起', c.moveIn + 'から', 'from ' + c.moveIn)}
      </Text>
      <View style={ui.row}>
        {c.habits.map((h) => (
          <Text style={ui.tag} key={h}>
            {habitText(h, lang)}
          </Text>
        ))}
      </View>
      {!!c.about && <Text style={ui.text}>{c.about}</Text>}
      {!!c.text && <Text style={ui.note}>{c.text}</Text>}
      {c.contact ? (
        <Text selectable style={ui.label}>
          {l('联系方式', '連絡先', 'Contact')} · {c.contact}
        </Text>
      ) : c.hello === 'received' ? (
        <View style={ui.row}>
          <Button
            mode="accent"
            label={l('可以聊聊', '話してみる', 'Yes, let’s talk')}
            disabled={busy}
            action={() => answer(true)}
          />
          <Button
            mode="soft"
            label={l('不了', '見送る', 'No thanks')}
            disabled={busy}
            action={() => answer(false)}
          />
        </View>
      ) : c.hello === 'sent' ? (
        <Text style={ui.muted}>
          {l('打过招呼了，等对方回应', '返事を待っています', 'Waiting for an answer')}
        </Text>
      ) : c.hello ? null : (
        <Command label={l('打个招呼', '声をかける', 'Say hello')} work={() => api.hello(c.id, text.trim())}>
          <Field
            label={l('写一句', 'ひとこと', 'A short message')}
            maxLength={200}
            multiline
            value={text}
            onChangeText={write}
          />
          <Text style={ui.muted}>
            {l(
              '对方同意后，你们才看得到彼此的联系方式。',
              '相手が承諾すると、お互いの連絡先が表示されます。',
              'Contacts are shown only if they say yes.',
            )}
          </Text>
        </Command>
      )}
    </View>
  )
}
function MyCard({ mine, done }: { mine?: RoommateCard; done: () => void }) {
  const { lang, api, refresh, toast } = useApp()
  const l = pick(lang)
  const { run, busy } = useWork()
  const [v, set] = useState({
    budgetMax: String(mine?.budgetMax ?? 60000),
    moveIn: mine?.moveIn ?? '',
    area: mine?.area ?? '',
    about: mine?.about ?? '',
    contact: mine?.contact ?? '',
  })
  const [habits, choose] = useState<Habit[]>(mine?.habits ?? [])
  const [hidden, hide] = useState(mine ? !(mine as { active?: boolean }).active : false)
  const field = (k: keyof typeof v, label: string, placeholder?: string) => (
    <Field
      label={label}
      value={v[k]}
      placeholder={placeholder}
      keyboardType={k === 'budgetMax' ? 'number-pad' : 'default'}
      onChangeText={(x) => set({ ...v, [k]: x })}
    />
  )
  return (
    <View style={ui.box}>
      <Text style={ui.h3}>{l('先介绍一下自己', '自己紹介', 'Introduce yourself')}</Text>
      {field(
        'budgetMax',
        l('每人每月最多（日元）', '1人あたりの上限（月・円）', 'Your share per month (¥)'),
      )}
      {field('moveIn', l('想什么时候住', '入居希望日', 'Move-in'), 'YYYY-MM-DD')}
      {field(
        'area',
        l('想住哪一带', '希望エリア', 'Area'),
        l('高田马场、早稻田', '高田馬場・早稲田', 'Takadanobaba, Waseda'),
      )}
      <View style={ui.row}>
        {roommateHabits.map((h) => (
          <Chip
            key={h}
            label={habitText(h, lang)}
            selected={habits.includes(h)}
            action={() => choose(habits.includes(h) ? habits.filter((x) => x !== h) : [...habits, h])}
          />
        ))}
      </View>
      {field('about', l('还想说的', 'ひとこと', 'Anything else'))}
      {field(
        'contact',
        l(
          '联系方式（双方都同意后才给对方看）',
          '連絡先（双方が承諾した相手にだけ表示）',
          'Contact (shown only after both agree)',
        ),
      )}
      <Chip
        label={l('先收起，不让别人看到', '今は非表示にする', 'Hide my card for now')}
        selected={hidden}
        action={() => hide(!hidden)}
      />
      <Button
        mode="accent"
        label={l('保存', '保存', 'Save')}
        disabled={busy || !v.area.trim() || v.contact.trim().length < 2}
        action={() =>
          void run(async () => {
            await api.saveRoommate({
              budgetMax: Number(v.budgetMax),
              moveIn: v.moveIn || null,
              area: v.area.trim(),
              habits,
              about: v.about.trim(),
              contact: v.contact.trim(),
              active: !hidden,
            })
            done()
            refresh()
            toast(l('存好了', '保存しました', 'Saved'))
          })
        }
      />
    </View>
  )
}
export function Roommates() {
  const { lang, navigate } = useApp()
  const l = pick(lang)
  const res = useLoad('roommates', (a) => a.roommates())
  const [editing, edit] = useState(false)
  if (!res.data) return <Wait {...res} />
  const { mine, items, school, verified } = res.data
  if (!verified)
    return (
      <View style={ui.box}>
        <Text style={ui.text}>
          {school
            ? l(
                '找室友只对同校同学开放。请用学校邮箱（.ac.jp 结尾）登录。',
                '同じ学校の学生限定です。学校のメール（.ac.jp）でログインしてください。',
                'Only for students of the same school. Sign in with your school address (.ac.jp).',
              )
            : l(
                '先在个人资料里选学校，再用学校邮箱（.ac.jp 结尾）登录。',
                'プロフィールで学校を選び、学校のメール（.ac.jp）でログインしてください。',
                'Choose your school in your profile and sign in with your school address (.ac.jp).',
              )}
        </Text>
        <Button
          label={l('去选学校', '学校を選ぶ', 'Choose school')}
          action={() => navigate({ tab: 'me', sub: 'profile' })}
        />
      </View>
    )
  return (
    <>
      <Text style={ui.muted}>
        {l(school + '的同学。', school + 'の学生だけに表示されます。', 'Students at ' + school + ' only.')}
      </Text>
      {mine && !editing ? (
        <View style={[ui.box, ui.between]}>
          <Text style={[ui.label, ui.flex]}>
            {l('我的卡片', '自分のカード', 'My card')} · {mine.area} · {yen(mine.budgetMax)}
            {!mine.active && ' · ' + l('已收起', '非表示', 'hidden')}
          </Text>
          <Button mode="soft" label={l('修改', '編集', 'Edit')} action={() => edit(true)} />
        </View>
      ) : (
        <MyCard mine={mine ?? undefined} done={() => edit(false)} />
      )}
      {mine?.active && !items.length && (
        <Text style={ui.note}>
          {l(
            '还没有同校同学在找。你的卡片已经在了。',
            'まだ募集中の学生はいません。あなたのカードは公開中です。',
            'Nobody else is looking yet. Your card is up.',
          )}
        </Text>
      )}
      {items.map((c) => (
        <Person key={c.id} c={c} />
      ))}
    </>
  )
}
