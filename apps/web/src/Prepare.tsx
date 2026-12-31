import { useState } from 'react'
import { Check, ExternalLink, Users } from 'lucide-react'
import {
  habitText,
  jstDate,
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
import { saveDevice, useDeviceStore } from './device'
import { useAction, useData, useShell, Empty, Loading } from './state'
import { ConfirmAction, textOf } from './Controls'

export function Tick({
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
    <button type="button" className="tick" role="checkbox" aria-checked={on} onClick={set}>
      <i>{on && <Check size={15} />}</i>
      <span>
        <b>{title}</b>
        <small>{hint}</small>
      </span>
      {side && <em>{side}</em>}
    </button>
  )
}
export function JourneyLine() {
  const { lang } = useShell()
  const l = pick(lang)
  const all = useData('journey', async (a) => {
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
    <section className="journey" aria-label={l('走到哪一步了', '現在の進み具合', 'Where you are')}>
      <h2>{l('走到哪一步了', '現在の進み具合', 'Where you are')}</h2>
      <ol>
        {journey(all.data, lang).map((s) => (
          <li key={s.key} data-state={s.state} aria-current={s.state === 'now' ? 'step' : undefined}>
            <i>{s.state === 'done' && <Check size={14} />}</i>
            <b>{s.title}</b>
            <small>{s.time}</small>
            {s.state === 'now' && <p>{s.who}</p>}
          </li>
        ))}
      </ol>
    </section>
  )
}
export function Prepare() {
  const { lang } = useShell()
  const l = pick(lang)
  const device = useDeviceStore()
  const abroad = device.steps.abroad ?? false
  const list = papers(abroad, lang)
  const [date, enter] = useState(device.moveIn ?? '')
  const ready = list.filter((p) => device.papers[p.key]).length
  const todo = settling(date || undefined, lang)
  const flip = (k: 'papers' | 'steps', key: string) =>
    saveDevice((d) => ({ [k]: { ...d[k], [key]: !d[k][key] } }))
  return (
    <div className="flow">
      <section className="flow">
        <div className="head">
          <h2>{l('申请要用的资料', '申込みに必要な書類', 'Papers for applying')}</h2>
          <b>
            {ready} / {list.length}
          </b>
        </div>
        <label className="check">
          <input type="checkbox" checked={abroad} onChange={() => flip('steps', 'abroad')} />
          {l('我现在还在国外', '現在は海外にいます', 'I am still abroad')}
        </label>
        <div className="ticks">
          {list.map((p) => (
            <Tick
              key={p.key}
              title={p.title}
              hint={p.hint}
              on={!!device.papers[p.key]}
              set={() => flip('papers', p.key)}
            />
          ))}
        </div>
      </section>
      <section className="flow">
        <h2>{l('入住前后要办的事', '入居前後の手続き', 'Before and after moving in')}</h2>
        <label>
          {l('入住日', '入居日', 'Move-in date')}
          <input
            type="date"
            value={date}
            onChange={(e) => {
              enter(e.target.value)
              saveDevice({ moveIn: e.target.value })
            }}
          />
        </label>
        <div className="ticks">
          {todo.map((c) => {
            const on = !!device.steps[c.key]
            const late = !on && c.left !== undefined && c.left < 0
            return (
              <Tick
                key={c.key}
                title={c.title}
                hint={c.hint}
                on={on}
                set={() => flip('steps', c.key)}
                side={
                  c.due
                    ? late
                      ? l('已过 ' + -c.left! + ' 天', -c.left! + '日超過', -c.left! + ' days late')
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
        </div>
        <a className="link" href={settleSource} target="_blank" rel="noreferrer">
          {l(
            '住址登记的官方说明',
            '住居地の届出（出入国在留管理庁）',
            'Official page on registering your address',
          )}
          <ExternalLink size={14} />
        </a>
      </section>
    </div>
  )
}
function Person({ c }: { c: RoommateCard }) {
  const { lang, api, update } = useShell()
  const l = pick(lang)
  const { run, pending } = useAction()
  const answer = (accept: boolean) =>
    void run(async () => {
      await api.answerHello(c.id, accept)
      update()
    })
  return (
    <article className="box flow person">
      <div className="head">
        <h3>{c.nickname}</h3>
        <b>{l(yen(c.budgetMax) + ' 以内', yen(c.budgetMax) + '以内', 'Up to ' + yen(c.budgetMax))}</b>
      </div>
      <p>
        {c.area}
        {c.moveIn && ' · ' + l(c.moveIn + ' 起', c.moveIn + 'から', 'from ' + c.moveIn)}
      </p>
      <div className="chips">
        {c.habits.map((h) => (
          <span className="tag" key={h}>
            {habitText(h, lang)}
          </span>
        ))}
      </div>
      {c.about && <p>{c.about}</p>}
      {c.text && <p className="note">{c.text}</p>}
      {c.contact ? (
        <p>
          <b>{l('联系方式', '連絡先', 'Contact')}</b> · {c.contact}
        </p>
      ) : c.hello === 'received' ? (
        <div className="actions">
          <button className="btn" disabled={pending} onClick={() => answer(true)}>
            {l('可以聊聊', '話してみる', 'Yes, let’s talk')}
          </button>
          <button className="soft" disabled={pending} onClick={() => answer(false)}>
            {l('不了', '見送る', 'No thanks')}
          </button>
        </div>
      ) : c.hello === 'sent' ? (
        <small>{l('打过招呼了，等对方回应', '返事を待っています', 'Waiting for an answer')}</small>
      ) : c.hello ? null : (
        <ConfirmAction
          title={l('打个招呼', '声をかける', 'Say hello')}
          work={(fd) => api.hello(c.id, textOf(fd, 'text'))}
        >
          <label>
            {l('写一句', 'ひとこと', 'A short message')}
            <textarea name="text" required maxLength={200} rows={3} />
          </label>
          <p className="muted">
            {l(
              '对方同意后，你们才看得到彼此的联系方式。',
              '相手が承諾すると、お互いの連絡先が表示されます。',
              'Contacts are shown only if they say yes.',
            )}
          </p>
        </ConfirmAction>
      )}
    </article>
  )
}
export function Roommates() {
  const { lang, api, update, toast } = useShell()
  const l = pick(lang)
  const res = useData('roommates', (a) => a.roommates())
  const { run, pending } = useAction()
  const [editing, edit] = useState(false)
  if (!res.data) return <Loading {...res} />
  const { mine, items, school, verified } = res.data
  if (!verified)
    return (
      <Empty>
        <Users />
        <p>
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
        </p>
        <a className="btn fit" href="/me/edit">
          {l('去选学校', '学校を選ぶ', 'Choose school')}
        </a>
      </Empty>
    )
  return (
    <div className="flow">
      <p className="muted">
        {l(school + '的同学。', school + 'の学生だけに表示されます。', 'Students at ' + school + ' only.')}
      </p>
      {mine && !editing ? (
        <div className="box head">
          <span>
            <b>{l('我的卡片', '自分のカード', 'My card')}</b> · {mine.area} · {yen(mine.budgetMax)}
            {!mine.active && ' · ' + l('已收起', '非表示', 'hidden')}
          </span>
          <button className="soft" onClick={() => edit(true)}>
            {l('修改', '編集', 'Edit')}
          </button>
        </div>
      ) : (
        <form
          className="box flow"
          onSubmit={(e) => {
            e.preventDefault()
            const fd = new FormData(e.currentTarget)
            void run(async () => {
              await api.saveRoommate({
                budgetMax: Number(fd.get('budgetMax')),
                moveIn: textOf(fd, 'moveIn') || null,
                area: textOf(fd, 'area'),
                habits: fd.getAll('habit') as Habit[],
                about: textOf(fd, 'about'),
                contact: textOf(fd, 'contact'),
                active: !fd.has('hide'),
              })
              edit(false)
              update()
              toast(l('存好了', '保存しました', 'Saved'))
            })
          }}
        >
          <h3>{l('先介绍一下自己', '自己紹介', 'Introduce yourself')}</h3>
          <div className="editorgrid">
            <label>
              {l('每人每月最多', '1人あたりの上限（月）', 'Your share, at most per month')}
              <input
                type="number"
                name="budgetMax"
                min={10000}
                max={500000}
                step={1000}
                required
                defaultValue={mine?.budgetMax ?? 60000}
              />
            </label>
            <label>
              {l('想什么时候住', '入居希望日', 'Move-in')}
              <input type="date" name="moveIn" min={jstDate()} defaultValue={mine?.moveIn ?? ''} />
            </label>
          </div>
          <label>
            {l('想住哪一带', '希望エリア', 'Area')}
            <input
              name="area"
              required
              maxLength={60}
              defaultValue={mine?.area}
              placeholder={l('高田马场、早稻田', '高田馬場・早稲田', 'Takadanobaba, Waseda')}
            />
          </label>
          <div className="chips">
            {roommateHabits.map((h) => (
              <label className="check" key={h}>
                <input type="checkbox" name="habit" value={h} defaultChecked={mine?.habits.includes(h)} />
                {habitText(h, lang)}
              </label>
            ))}
          </div>
          <label>
            {l('还想说的', 'ひとこと', 'Anything else')}
            <textarea name="about" maxLength={300} rows={2} defaultValue={mine?.about} />
          </label>
          <label>
            {l(
              '联系方式（双方都同意后才给对方看）',
              '連絡先（双方が承諾した相手にだけ表示）',
              'Contact (shown only after both agree)',
            )}
            <input
              name="contact"
              required
              minLength={2}
              maxLength={80}
              defaultValue={mine?.contact ?? ''}
            />
          </label>
          <label className="check">
            <input type="checkbox" name="hide" defaultChecked={mine?.active === false} />
            {l('先收起，不让别人看到', '今は非表示にする', 'Hide my card for now')}
          </label>
          <button className="btn" disabled={pending}>
            {l('保存', '保存', 'Save')}
          </button>
        </form>
      )}
      {mine?.active && !items.length && (
        <Empty>
          <p>
            {l(
              '还没有同校同学在找。你的卡片已经在了。',
              'まだ募集中の学生はいません。あなたのカードは公開中です。',
              'Nobody else is looking yet. Your card is up.',
            )}
          </p>
        </Empty>
      )}
      {items.map((c) => (
        <Person key={c.id} c={c} />
      ))}
    </div>
  )
}
