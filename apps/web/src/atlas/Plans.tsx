import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Bell, BellRing, Heart, Layers2, Trash2, Undo2, X } from 'lucide-react'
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
  type Chip,
  type Frequency,
  type Property,
  type Visit,
} from '@iesora/shared'
import { useAction, useData, useShell, Dialog, Empty, Loading } from '../state'
import { readDevice, saveDevice, useDeviceStore, type SavedSearch } from '../device'
import { SiteLink } from '../sitePaths'
import { Gallery } from './Gallery'
import { StatusPills } from './AtlasCard'

export function SaveSearch({
  params,
  schoolId,
  chips,
  homes,
}: {
  params: URLSearchParams
  schoolId?: string
  chips: Chip[]
  homes: Property[]
}) {
  const { lang, user, api, toast, update } = useShell()
  const l = pick(lang)
  const { searches } = useDeviceStore()
  const { run, pending } = useAction()
  const query = searchQuery(params, schoolId)
  const saved = searches.find((s) => s.query === query)
  const name = searchName(chips, lang)
  const click = () =>
    run(async () => {
      if (saved) {
        if (user?.role === 'student') {
          const stored = (await api.searches()).find((s) => s.query === query)
          if (stored) await api.removeSearch(stored.id)
          update()
        }
        saveDevice((d) => ({ searches: d.searches.filter((s) => s.query !== query) }))
        toast(l('不再提醒这组条件', 'この条件の通知を止めました', 'Stopped watching this search'))
        return
      }
      if (user?.role === 'student') {
        await api.saveSearch({ name, query })
        update()
      }
      const visit = visitOf(homes)
      const entry: SavedSearch = { id: query, name, query, ...visit }
      saveDevice((d) => ({ searches: [entry, ...d.searches].slice(0, 10) }))
      toast(
        user?.role === 'student'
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
    <button
      type="button"
      className="at-save-search"
      aria-pressed={!!saved}
      disabled={pending}
      onClick={() => void click()}
    >
      {saved ? <BellRing size={15} /> : <Bell size={15} />}
      {saved
        ? l('已在留意新房', '新着を通知中', 'Watching')
        : l('有新房告诉我', '新着を通知', 'Tell me about new homes')}
    </button>
  )
}
/** Remembers the last visit once per tab, so reloading does not wipe out the news. */
let earlier: Visit | undefined | null = null
export function useNews(rows: readonly Property[] | undefined) {
  if (earlier === null && rows) {
    earlier = readDevice().visit
  }
  useEffect(() => {
    if (rows?.length) saveDevice({ visit: visitOf(rows) })
  }, [rows])
  return visitNews(earlier ?? undefined, rows ?? [])
}
export function NewsBar({ rows, open }: { rows: readonly Property[]; open: (id: string) => void }) {
  const { lang } = useShell()
  const l = pick(lang)
  const { fresh, cheaper } = useNews(rows)
  const [closed, close] = useState(false)
  if (closed || (!fresh.length && !cheaper.length)) return null
  const names = [...cheaper, ...fresh].slice(0, 3)
  return (
    <div className="at-news" role="status">
      <p>
        <b>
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
        </b>
        <button type="button" aria-label={l('知道了', '閉じる', 'Dismiss')} onClick={() => close(true)}>
          <X size={15} />
        </button>
      </p>
      <div>
        {names.map((p) => (
          <button type="button" key={p.id} onClick={() => open(p.id)}>
            {p.title} <span>{yen(p.monthly)}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
/** One home at a time: right keeps it, left skips it. Arrow keys and buttons do the same. */
export function Deck({ homes, close }: { homes: Property[]; close: () => void }) {
  const { lang, favoriteIds, toggleFavorite } = useShell()
  const l = pick(lang)
  // The queue is fixed when the deck opens; hiding a card must not reshuffle the rest.
  const [queue] = useState(() => homes.filter((p) => !favoriteIds.has(p.id)))
  const [at, move] = useState(0)
  const [drag, setDrag] = useState(0)
  const [past, remember] = useState<boolean[]>([])
  const start = useRef<{ x: number; y: number }>(undefined)
  const p = queue[at],
    after = queue[at + 1]
  const decide = async (keep: boolean) => {
    if (!p) return
    setDrag(0)
    if (keep) {
      await toggleFavorite(p)
    } else saveDevice((d) => ({ hidden: { ...d.hidden, [p.id]: 'other' } }))
    remember([...past, keep])
    move(at + 1)
  }
  const undo = async () => {
    const last = queue[at - 1]
    if (!last) return
    if (past.at(-1)) {
      if (favoriteIds.has(last.id)) await toggleFavorite(last)
    } else
      saveDevice((d) => {
        const next = { ...d.hidden }
        delete next[last.id]
        return { hidden: next }
      })
    remember(past.slice(0, -1))
    move(at - 1)
  }
  const down = (e: PointerEvent) => {
    if ((e.target as Element).closest('button,a')) return
    start.current = { x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const up = () => {
    if (!start.current) return
    start.current = undefined
    if (Math.abs(drag) > 90) void decide(drag > 0)
    else setDrag(0)
  }
  const total = p && knownInitial(p)
  return (
    <Dialog title={l('一套一套看', '1件ずつ見る', 'One at a time')} close={close}>
      <div
        className="at-deck"
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') void decide(true)
          if (e.key === 'ArrowLeft') void decide(false)
        }}
      >
        <p className="at-deck-count">
          {p
            ? at + 1 + ' / ' + queue.length
            : l(
                '看完了，收藏了 ' + past.filter(Boolean).length + ' 套',
                '終わりです。' + past.filter(Boolean).length + '件を保存',
                'All done. ' + past.filter(Boolean).length + ' saved',
              )}
        </p>
        {p ? (
          <div className="at-deck-stack">
            {after && (
              <div className="at-deck-card behind" aria-hidden="true">
                <Gallery p={after} large />
              </div>
            )}
            <div
              key={p.id}
              className="at-deck-card"
              onPointerDown={down}
              onPointerMove={(e) => start.current && setDrag(e.clientX - start.current.x)}
              onPointerUp={up}
              onPointerCancel={() => {
                start.current = undefined
                setDrag(0)
              }}
              style={{ transform: drag ? `translateX(${drag}px) rotate(${drag / 26}deg)` : undefined }}
            >
              <Gallery p={p} large />
              {Math.abs(drag) > 30 && (
                <strong className={'at-deck-stamp ' + (drag > 0 ? 'keep' : 'skip')}>
                  {drag > 0 ? l('收藏', '保存', 'Save') : l('跳过', 'スキップ', 'Skip')}
                </strong>
              )}
              <div className="at-deck-text">
                <h3>
                  <SiteLink href={'/rent/' + p.id}>{p.title}</SiteLink>
                </h3>
                <p>
                  <b>{yen(p.monthly)}</b> / {l('月', '月', 'mo')} · {l('入住 ', '初期 ', 'Move-in ')}
                  {total === undefined ? l('待确认', '未確認', 'pending') : yen(total)}
                </p>
                <p>
                  {p.trip ? tripText(p.trip, lang) + ' · ' : ''}
                  {p.layout} · {p.sizeSqm} m²
                </p>
                <StatusPills p={p} />
              </div>
            </div>
          </div>
        ) : (
          <SiteLink className="at-cta" href="/me/favorites">
            {l('去看收藏', '保存した物件へ', 'See saved homes')}
          </SiteLink>
        )}
        <div className="at-deck-actions">
          <button
            type="button"
            disabled={!at}
            onClick={() => void undo()}
            aria-label={l('退回上一套', '1つ戻る', 'Undo')}
          >
            <Undo2 />
          </button>
          <button type="button" className="skip" disabled={!p} onClick={() => void decide(false)}>
            <X /> {l('跳过', 'スキップ', 'Skip')}
          </button>
          <button type="button" className="keep" disabled={!p} onClick={() => void decide(true)}>
            <Heart /> {l('收藏', '保存', 'Save')}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
export const DeckButton = ({ open }: { open: () => void }) => {
  const { lang } = useShell()
  return (
    <button type="button" className="at-save-search" onClick={open}>
      <Layers2 size={15} /> {pick(lang)('一套一套看', '1件ずつ見る', 'One at a time')}
    </button>
  )
}
/** Saved searches and where alerts go. */
export function Alerts() {
  const { lang, api, update, toast } = useShell()
  const l = pick(lang)
  const list = useData('searches', (a) => a.searches())
  const way = useData('alert-channel', (a) => a.get<AlertWay>('/me/alert-channel'))
  const { run, pending } = useAction()
  const [linking, link] = useState<AlertWay['line']>()
  if (!list.data || !way.data) return <Loading {...(list.error ? list : way)} />
  const names: Record<string, string> = {
    app: l('站内消息', 'アプリ内', 'In app'),
    email: l('邮件', 'メール', 'Email'),
    line: 'LINE',
  }
  return (
    <div className="flow">
      <h2>{l('留意中的条件', '通知中の条件', 'Watched searches')}</h2>
      {!list.data.length && (
        <Empty>
          <p>
            {l(
              '在找房页点「有新房告诉我」，就会出现在这里。',
              '検索画面の「新着を通知」で追加できます。',
              'Tap “Tell me about new homes” on the search page.',
            )}
          </p>
          <a className="btn fit" href="/rent">
            {l('去找房', '物件を探す', 'Find homes')}
          </a>
        </Empty>
      )}
      {list.data.map((s) => (
        <div className="box at-alert" key={s.id}>
          <a href={'/rent?' + (s.query || 'view=map')}>
            <b>{s.name}</b>
            <small>
              {l('现在 ' + s.total + ' 套', '現在' + s.total + '件', s.total + ' now')}
              {s.fresh > 0 && <em>{l(s.fresh + ' 套新的', '新着' + s.fresh + '件', s.fresh + ' new')}</em>}
            </small>
          </a>
          <select
            aria-label={l('提醒频率', '通知の頻度', 'How often')}
            value={s.frequency}
            disabled={pending}
            onChange={(e) =>
              void run(async () => {
                await api.editSearch(s.id, { frequency: e.target.value as Frequency })
                update()
              })
            }
          >
            {frequencies.map((f) => (
              <option key={f} value={f}>
                {frequencyText(f, lang)}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="icon"
            aria-label={l('删除', '削除', 'Delete') + ' · ' + s.name}
            disabled={pending}
            onClick={() =>
              void run(async () => {
                await api.removeSearch(s.id)
                saveDevice((d) => ({ searches: d.searches.filter((x) => x.query !== s.query) }))
                update()
              })
            }
          >
            <Trash2 size={17} />
          </button>
        </div>
      ))}
      <h2>{l('提醒发到哪里', '通知の受け取り先', 'Where alerts go')}</h2>
      <div className="chips">
        {alertChannels.map((c) => (
          <label className="check" key={c}>
            <input
              type="radio"
              name="channel"
              checked={way.data!.channel === c}
              disabled={
                pending || !way.data!.available.includes(c) || (c === 'email' && !way.data!.hasEmail)
              }
              onChange={() =>
                void run(async () => {
                  if (c === 'line' && !way.data!.line.linked) {
                    link((await api.send<AlertWay>('/me/line', 'POST', {})).line)
                    return
                  }
                  await api.send('/me/alert-channel', 'PUT', { channel: c })
                  way.reload()
                  toast(l('改好了', '変更しました', 'Updated'))
                })
              }
            />
            {names[c]}
            {!way.data!.available.includes(c) && (
              <small>{l('还没接通', '準備中', 'Not connected yet')}</small>
            )}
            {c === 'email' && way.data!.available.includes(c) && !way.data!.hasEmail && (
              <small>
                {l('先用邮箱登录', 'メールでログインすると使えます', 'Sign in with an email first')}
              </small>
            )}
          </label>
        ))}
      </div>
      {way.data.line.linked && (
        <button
          type="button"
          className="link fit"
          disabled={pending}
          onClick={() =>
            void run(async () => {
              await api.send('/me/line', 'DELETE')
              way.reload()
              toast(l('已解除 LINE，改回站内消息', 'LINE連携を解除しました', 'LINE disconnected'))
            })
          }
        >
          {l('解除 LINE 绑定', 'LINE連携を解除', 'Disconnect LINE')}
        </button>
      )}
      {linking?.code && linking.addUrl && (
        <Dialog title={l('绑定 LINE', 'LINEと連携', 'Connect LINE')} close={() => link(undefined)}>
          <ol className="line-steps">
            <li>
              <a className="btn" href={linking.addUrl} target="_blank" rel="noreferrer">
                {l('加住晴为 LINE 好友', '住晴を友だち追加', 'Add Iesora on LINE')}
              </a>
            </li>
            <li>
              {l(
                '把这串字发给它，15 分钟内有效',
                'このコードを15分以内に送信',
                'Send it this code within 15 minutes',
              )}
              <b className="line-code">{linking.code}</b>
            </li>
            <li>
              <button
                type="button"
                className="outline"
                disabled={pending}
                onClick={() =>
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
                    way.reload()
                    toast(l('绑定好了', '連携しました', 'Connected'))
                  })
                }
              >
                {l('我发好了', '送信しました', 'I sent it')}
              </button>
            </li>
          </ol>
        </Dialog>
      )}
    </div>
  )
}
