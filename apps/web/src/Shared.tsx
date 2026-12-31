import { useEffect, useState } from 'react'
import { ArrowRight, Copy, Map as MapIcon, Share2, Trash2, Users } from 'lucide-react'
import { pick, rankShared, tokyoTime, yen, type Client, type Property } from '@iesora/shared'
import { useAction, useData, useShell, Dialog, Empty, Loading } from './state'
import { HomeCard } from './Home'
import { SiteLink } from './sitePaths'
import { useDeviceStore } from './device'
import { compareUrl } from './atlas/query'
import { Stars } from './Notes'

/** The public sample site runs without a server, so nothing can be shared from it. */
const online = (api: Client) => 'lists' in api
const raterKey = 'iesora.rater.v1'
type Rater = { key: string; name: string }
function rater(): Rater {
  try {
    const v = JSON.parse(localStorage.getItem(raterKey) ?? 'null') as Rater | null
    if (v?.key) return v
  } catch {
    /* Storage is unavailable: a new identity per page is fine. */
  }
  return { key: crypto.randomUUID(), name: '' }
}
const linkOf = (id: string) => location.origin + '/shared/' + id
async function sendLink(title: string, url: string) {
  // The share sheet covers WeChat, LINE and mail on phones; computers get the link copied.
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    await navigator.share({ title, url }).catch(() => {})
    return false
  }
  await navigator.clipboard.writeText(url)
  return true
}
export function ShareListButton({ homes }: { homes: Property[] }) {
  const { lang, api, user, login, toast, update } = useShell()
  const l = pick(lang)
  const [open, show] = useState(false)
  const [chosen, choose] = useState<string[]>([])
  const [title, name] = useState('')
  const { run, pending } = useAction()
  if (!online(api) || !homes.length) return null
  return (
    <>
      <button
        type="button"
        className="soft"
        onClick={() => {
          if (!user) return login()
          choose(homes.slice(0, 20).map((p) => p.id))
          name(l('一起选房', '一緒に選ぶ物件', 'Homes to choose from'))
          show(true)
        }}
      >
        <Users size={17} />
        {l('发给家人一起选', '家族・友人と選ぶ', 'Choose together')}
      </button>
      {open && (
        <Dialog
          title={l('发给家人一起选', '家族・友人と選ぶ', 'Choose together')}
          close={() => show(false)}
        >
          <form
            className="flow"
            onSubmit={(e) => {
              e.preventDefault()
              void run(async () => {
                const { id } = await api.shareList(title, chosen)
                update()
                show(false)
                const copied = await sendLink(title, linkOf(id)).catch(() => false)
                toast(
                  copied
                    ? l('链接已复制，发给家人就能打分', 'リンクをコピーしました', 'Link copied')
                    : l('清单建好了，在收藏页随时能再发', 'リストを作成しました', 'List created'),
                )
              })
            }}
          >
            <p className="muted">
              {l(
                '对方不用注册，打开链接就能看房、打分、留言。看不到你的电话和邮箱。',
                '相手は登録不要です。リンクから閲覧・評価・コメントできます。連絡先は表示されません。',
                'No sign-up needed. They can view, rate and comment. Your contact details stay hidden.',
              )}
            </p>
            <label>
              {l('清单名字', 'リスト名', 'List name')}
              <input value={title} maxLength={60} required onChange={(e) => name(e.target.value)} />
            </label>
            <div className="share-picks">
              {homes.map((p) => (
                <label className="check" key={p.id}>
                  <input
                    type="checkbox"
                    checked={chosen.includes(p.id)}
                    onChange={(e) =>
                      choose(
                        e.target.checked
                          ? [...chosen, p.id].slice(0, 20)
                          : chosen.filter((x) => x !== p.id),
                      )
                    }
                  />
                  {p.title} <small>{yen(p.monthly)}</small>
                </label>
              ))}
            </div>
            <button className="btn orange" disabled={!chosen.length || pending}>
              <Share2 size={16} />
              {l('生成链接', 'リンクを作成', 'Create link')}
            </button>
          </form>
        </Dialog>
      )}
    </>
  )
}
function MyLists() {
  const { lang, api, toast, update } = useShell()
  const l = pick(lang)
  const lists = useData('lists', (a) => a.lists())
  const { run, pending } = useAction()
  if (!lists.data?.length) return null
  return (
    <div className="my-lists">
      {lists.data.map((x) => (
        <div className="box" key={x.id}>
          <a href={'/shared/' + x.id}>
            <b>{x.title}</b>
            <small>
              {l(
                x.homes + ' 套 · ' + x.people + ' 人打过分',
                x.homes + '件・' + x.people + '人が評価',
                x.homes + ' homes · ' + x.people + ' rated',
              )}
            </small>
          </a>
          <button
            type="button"
            className="icon"
            aria-label={l('再发一次链接', 'リンクを送る', 'Send link') + ' · ' + x.title}
            onClick={() =>
              void sendLink(x.title, linkOf(x.id)).then(
                (copied) => copied && toast(l('链接已复制', 'コピーしました', 'Link copied')),
                () => toast(linkOf(x.id)),
              )
            }
          >
            <Copy size={17} />
          </button>
          <button
            type="button"
            className="icon"
            disabled={pending}
            aria-label={l('停止分享', '共有を停止', 'Stop sharing') + ' · ' + x.title}
            onClick={() =>
              void run(async () => {
                await api.removeList(x.id)
                update()
                toast(l('链接已经失效', 'リンクを無効にしました', 'The link no longer works'))
              })
            }
          >
            <Trash2 size={17} />
          </button>
        </div>
      ))}
    </div>
  )
}
export function SavedHomes({ homes }: { homes: Property[] }) {
  const { lang, api } = useShell()
  const l = pick(lang)
  const { notes } = useDeviceStore()
  return (
    <div className="flow">
      {homes.length > 0 && (
        <div className="saved-bar">
          <SiteLink className="soft" href="/rent?view=map&saved=1">
            <MapIcon size={17} />
            {l('放在地图上看', '地図で見る', 'See on the map')}
          </SiteLink>
          {homes.length > 1 && (
            <SiteLink className="soft" href={compareUrl(homes.slice(0, 3).map((p) => p.id))}>
              {l(
                '对比前 ' + Math.min(3, homes.length) + ' 套',
                '上位' + Math.min(3, homes.length) + '件を比較',
                'Compare top ' + Math.min(3, homes.length),
              )}
              <ArrowRight size={16} />
            </SiteLink>
          )}
          <ShareListButton homes={homes} />
        </div>
      )}
      {online(api) && <MyLists />}
      <div className="cards">
        {homes.map((p) => (
          <div key={p.id}>
            <HomeCard p={p} />
            {notes[p.id] && (notes[p.id]!.stars > 0 || notes[p.id]!.text) && (
              <SiteLink className="saved-note" href={'/rent/' + p.id + '?note=1'}>
                {notes[p.id]!.stars > 0 && (
                  <Stars value={notes[p.id]!.stars} label={l('我的打分', '自分の評価', 'My rating')} />
                )}
                {notes[p.id]!.text}
              </SiteLink>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
export function SharedPage({ id }: { id: string }) {
  const { lang, api, toast } = useShell()
  const l = pick(lang)
  const res = useData('shared/' + id, (a) => a.sharedList(id))
  const [me, setMe] = useState(rater)
  const [draft, write] = useState<Record<string, { stars: number; text: string }>>({})
  const { run, pending } = useAction()
  // Everyone sees new ratings without reloading.
  useEffect(() => {
    const timer = setInterval(() => !document.hidden && res.reload(), 10000)
    return () => clearInterval(timer)
  }, [id, api])
  if (!res.data)
    return res.error ? (
      <Empty>
        <p>
          {l(
            '这份清单已经停止分享，或链接不完整。',
            'このリストは共有を終了したか、リンクが正しくありません。',
            'This list is no longer shared, or the link is incomplete.',
          )}
        </p>
      </Empty>
    ) : (
      <Loading />
    )
  const list = res.data
  const rename = (name: string) => {
    const next = { ...me, name }
    setMe(next)
    try {
      localStorage.setItem(raterKey, JSON.stringify(next))
    } catch {
      /* The name is kept for this page only. */
    }
  }
  return (
    <div className="flow shared">
      <header>
        <small>
          {l(
            list.owner + ' 想请你一起选',
            list.owner + 'さんからの相談',
            list.owner + ' would like your opinion',
          )}
        </small>
        <h1>{list.title}</h1>
        <label>
          {l('你是谁', 'お名前', 'Your name')}
          <input
            value={me.name}
            maxLength={20}
            placeholder={l('比如：妈妈', '例：母', 'e.g. Mum')}
            onChange={(e) => rename(e.target.value)}
          />
        </label>
      </header>
      {rankShared(list).map((item) => {
        const mine = draft[item.id] ?? { stars: 0, text: '' }
        const notes = list.notes.filter((n) => n.propertyId === item.id)
        return (
          <section className="shared-home" key={item.id}>
            {item.property ? (
              <HomeCard p={item.property} />
            ) : (
              <div className="empty">
                <b>{item.title}</b>
                <p>{l('已下架', '掲載終了', 'No longer listed')}</p>
              </div>
            )}
            <div className="shared-notes">
              <p className="shared-score">
                {item.average > 0 ? (
                  <>
                    <b>{item.average.toFixed(1)}</b>
                    <Stars value={Math.round(item.average)} label={l('平均', '平均', 'Average')} />
                    <small>{l(notes.length + ' 人', notes.length + '人', notes.length + ' rated')}</small>
                  </>
                ) : (
                  l('还没人打分', 'まだ評価がありません', 'No ratings yet')
                )}
              </p>
              {notes.map((n) => (
                <div className="shared-note" key={n.id}>
                  <b>{n.author}</b> <Stars value={n.stars} label={n.author} />
                  {n.text && <p>{n.text}</p>}
                  <small>{tokyoTime(n.updatedAt)}</small>
                </div>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!me.name.trim())
                    return toast(
                      l(
                        '先在上面写一下你是谁',
                        '先にお名前を入力してください',
                        'Add your name at the top first',
                      ),
                    )
                  void run(async () => {
                    // Store the key before the first rating, so a later edit replaces it.
                    rename(me.name.trim())
                    await api.rateHome(id, {
                      propertyId: item.id,
                      author: me.name.trim(),
                      authorKey: me.key,
                      stars: mine.stars,
                      text: mine.text.trim() || undefined,
                    })
                    write({ ...draft, [item.id]: { stars: 0, text: '' } })
                    res.reload()
                  })
                }}
              >
                <Stars
                  value={mine.stars}
                  set={(stars) => write({ ...draft, [item.id]: { ...mine, stars } })}
                  label={l('给这套打分', '評価する', 'Rate this home')}
                />
                {mine.stars > 0 && (
                  <>
                    <input
                      value={mine.text}
                      maxLength={300}
                      aria-label={l('留言', 'コメント', 'Comment')}
                      placeholder={l(
                        '想说一句吗（可不写）',
                        'ひとこと（任意）',
                        'Add a comment (optional)',
                      )}
                      onChange={(e) => write({ ...draft, [item.id]: { ...mine, text: e.target.value } })}
                    />
                    <button className="btn orange" disabled={pending}>
                      {l('提交', '送信', 'Submit')}
                    </button>
                  </>
                )}
              </form>
            </div>
          </section>
        )
      })}
    </div>
  )
}
