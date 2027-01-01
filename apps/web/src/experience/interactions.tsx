import { Homes } from '../Home'
import { SavedHomes } from '../Shared'
import { SiteLink, sitePath } from '../sitePaths'
import { useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  Copy,
  Heart,
  MapPin,
  MessageCircle,
  Share2,
  Trash2,
  Video,
} from 'lucide-react'
import { yen, jstDate, operationKey, tokyoTime, type Property } from '@iesora/shared'
import { Dialog, useShell, Empty, go } from '../state'
import { PropertyView, Costs } from '../Detail'
import { atlasCopy } from '../atlas/copy'
import { homes, sampleCosts, translation, sampleHome, samples } from './catalog'
import { lastMap, type Entry } from './local'
import { Calendar } from '../looks/parts'
import { QuickQuestions } from '../looks/Questions'

type Close = { close: () => void }
type Kind = 'inquiry' | 'viewing'
export function ShareSheet({ url: original, close }: { url: string } & Close) {
  const { lang } = useShell()
  const { l } = atlasCopy(lang)
  const [url, choose] = useState(original)
  const [copied, done] = useState(false),
    [manual, showManual] = useState(false)
  const copy = async (target = url) => {
    try {
      await navigator.clipboard.writeText(target)
      done(true)
      showManual(false)
    } catch {
      showManual(true)
    }
  }
  const share = async () => {
    try {
      await navigator.share({ title: '住晴 Iesora', url })
    } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError')) showManual(true)
    }
  }
  const root = url === location.origin + sitePath('/')
  return (
    <Dialog title={l('分享住晴', '住晴をシェア', 'Share Iesora')} close={close}>
      <div className="flow sample-share">
        <p>
          {root
            ? l('公开体验版', '公開デモ', 'Public demo')
            : l(
                '分享当前房源、对比或筛选结果',
                '物件・比較・検索条件を共有',
                'Share this listing, comparison or search',
              )}
        </p>
        <p className="muted">
          {l(
            '对方无需登录。收藏、咨询和预约留在你的设备上。',
            'ログイン不要です。お気に入りや問い合わせ・内見履歴は共有されません。',
            'No sign-in needed. Saved homes, questions and viewings stay on this device.',
          )}
        </p>
        <label>
          {l('公开链接', '公開リンク', 'Public link')}
          <input
            onFocus={(e) => e.target.select()}
            readOnly
            dir="ltr"
            value={url}
            onClick={(e) => e.currentTarget.select()}
          />
        </label>
        {manual && (
          <p role="status">
            {l(
              '请长按上方链接，选择复制。',
              'リンクを長押ししてコピーしてください。',
              'Press and hold to copy the link above.',
            )}
          </p>
        )}
        <div className="sample-actions">
          <button className="btn" type="button" onClick={() => copy()}>
            {copied ? <CheckCircle2 size={17} /> : <Copy size={17} />}
            {copied
              ? l('链接已复制', 'コピーしました', 'Link copied')
              : l('复制链接', 'コピー', 'Copy link')}
          </button>
          {typeof navigator.share === 'function' && (
            <button className="soft" type="button" onClick={share}>
              <Share2 size={17} />
              {l('系统分享', '共有', 'Share via device')}
            </button>
          )}
        </div>
        {original !== location.origin + sitePath('/') && (
          <button
            type="button"
            className="link"
            onClick={() => {
              const next = root ? original : location.origin + sitePath('/')
              choose(next)
              done(false)
              showManual(false)
            }}
          >
            {root
              ? l('改为分享当前页面', 'このページを共有', 'Share current page')
              : l('改为分享首页', 'トップを共有', 'Share the homepage')}
          </button>
        )}
      </div>
    </Dialog>
  )
}
function DemoNote() {
  const { lang } = useShell()
  const { l } = atlasCopy(lang)
  return (
    <p className="sample-note">
      {l(
        '本机演示 · 不会发送给中介，无需填写个人信息。',
        '端末内のデモです。不動産会社には送信されません。個人情報は不要です。',
        'Local demo only. Nothing goes to an agent. Please omit personal details.',
      )}
    </p>
  )
}
function Request({
  home,
  kind,
  close,
  add,
}: { home: Property; kind: Kind; add: (record: Entry) => void } & Close) {
  const { lang, t } = useShell(),
    { l } = atlasCopy(lang)
  const asking = kind === 'inquiry'
  const tomorrow = jstDate(new Date(Date.now() + 86400000))
  const [date, chooseDate] = useState(tomorrow),
    [time, chooseTime] = useState('14:00')
  const [mode, chooseMode] = useState<'online' | 'onsite'>('online')
  const [message, setMessage] = useState(t('sampleQuestion'))
  const [finished, finish] = useState(false)
  const [invalid, mark] = useState(false)
  const slot = date + 'T' + time + ':00+09:00'
  if (finished)
    return (
      <Dialog title={l('已保存在本机', 'この端末に保存しました', 'Saved on this device')} close={close}>
        <div className="flow sample-confirm">
          <CheckCircle2 size={40} />
          <h3>
            {home.title} · {t(asking ? 'inquire' : 'reserve')}
          </h3>
          <p>{asking ? message.trim() : t(mode) + ' · ' + date + ' ' + time + ' JST'}</p>
          <DemoNote />
          <button type="button" className="btn" onClick={() => go('/me/activity')}>
            {l('查看本机记录', '端末内の履歴', 'View local activity')}
          </button>
          <button type="button" className="soft" onClick={close}>
            {l('继续看房', '物件に戻る', 'Back to listing')}
          </button>
        </div>
      </Dialog>
    )
  return (
    <Dialog title={t(asking ? 'inquire' : 'reserve') + ' · ' + home.title} close={close}>
      <form
        className="flow"
        onSubmit={(e) => {
          e.preventDefault()
          if (asking && !message.trim()) return
          if (!asking && (!Number.isFinite(Date.parse(slot)) || Date.parse(slot) <= Date.now())) {
            mark(true)
            return
          }
          const common = { id: operationKey(), home: home.id, at: new Date().toISOString() }
          add(
            asking
              ? { ...common, kind: 'question', message: message.trim() }
              : { ...common, kind: 'tour', slot, mode },
          )
          finish(true)
        }}
      >
        <DemoNote />
        {asking && <QuickQuestions message={message} set={setMessage} />}
        {asking ? (
          <label>
            {t('question')}
            <textarea
              autoComplete="off"
              spellCheck={false}
              rows={4}
              maxLength={500}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
        ) : (
          <>
            <div className="sample-actions">
              {(['online', 'onsite'] as const).map((v) => (
                <button
                  type="button"
                  key={v}
                  className="soft"
                  aria-pressed={mode === v}
                  onClick={() => chooseMode(v)}
                >
                  {v === 'online' ? <Video size={17} /> : <MapPin size={17} />}
                  {t(v)}
                </button>
              ))}
            </div>
            <Calendar
              value={date}
              min={tomorrow}
              max={jstDate(new Date(Date.now() + 60 * 86400000))}
              set={(v) => {
                chooseDate(v)
                mark(false)
              }}
            />
            <p className="small muted">{l('时间是日本时间', '日本時間です', 'Japan time')}</p>
            <div className="sample-slots">
              {['10:00', '11:00', '13:00', '14:00', '15:00', '16:00'].map((v) => (
                <button
                  className="soft"
                  type="button"
                  key={v}
                  onClick={() => chooseTime(v)}
                  aria-pressed={time === v}
                >
                  {v}
                </button>
              ))}
            </div>
            {invalid && (
              <p role="alert">
                {l('请选择未来的日期。', '未来の日付を選んでください。', 'Select a future date.')}
              </p>
            )}
          </>
        )}
        <button className="btn" type="submit" disabled={asking ? !message.trim() : !date}>
          {asking
            ? l('保存模拟咨询', '問い合わせを保存', 'Save demo inquiry')
            : l('保存模拟预约', '内見を保存', 'Save demo viewing')}
          {!asking && ' '}
          {!asking && (
            <small>
              {Number(date.slice(5, 7))}/{Number(date.slice(8))} {time}
            </small>
          )}
        </button>
      </form>
    </Dialog>
  )
}
export function Listing({ home, add }: { home: Property; add: (record: Entry) => void }) {
  const { lang } = useShell(),
    { l } = atlasCopy(lang)
  const [kind, open] = useState<Kind>()
  const [app, step] = useState<0 | 1 | 2>(0),
    [date, setDate] = useState(''),
    [occupants, count] = useState('1')
  const { t, toast } = useShell()
  return (
    <>
      <PropertyView
        p={home}
        fees={sampleCosts(home.id)}
        contact={open}
        sampleText={translation(home, lang === 'ja' ? 'zh' : lang)}
        afterFees={
          <>
            <button className="outline" onClick={() => step(1)}>
              {l('体验申请流程', '申込を体験', 'Try an application')}
            </button>
            <SiteLink className="link" href="/guide/initial-costs">
              {l('怎么计算入住费用？', '初期費用の内訳を見る', 'How move-in costs work')}
            </SiteLink>
          </>
        }
      />
      {!!app && (
        <Dialog
          title={
            app === 2 ? l('核对费用和资料', '費用と内容を確認', 'Review costs & details') : t('leaseApply')
          }
          close={() => step(0)}
        >
          <DemoNote />
          {app === 1 ? (
            <form
              className="flow"
              onSubmit={(e) => {
                e.preventDefault()
                step(2)
              }}
            >
              <label>
                {t('moveIn')}
                <input
                  type="date"
                  required
                  value={date}
                  min={jstDate()}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
              <label>
                {t('occupants')}
                <input
                  type="number"
                  required
                  min={1}
                  max={30}
                  value={occupants}
                  onChange={(e) => count(e.target.value)}
                />
              </label>
              <button className="btn">
                {l('核对费用和资料', '費用と内容を確認', 'Review costs & details')}
              </button>
            </form>
          ) : (
            <div className="flow">
              <p>
                {home.title} · {date} · {occupants} · {yen(home.monthly)} / {t('month')}
              </p>
              <Costs fees={sampleCosts(home.id)} />
              <p className="note">
                {l(
                  '模拟申请不会保留房源或产生费用。',
                  '物件確保や費用の発生はありません。',
                  'A demo application does not reserve or charge.',
                )}
              </p>
              <div className="actions">
                <button className="soft" onClick={() => step(1)}>
                  {t('change')}
                </button>
                <button
                  className="btn"
                  type="button"
                  onClick={() => {
                    add({
                      id: operationKey(),
                      at: new Date().toISOString(),
                      kind: 'form',
                      home: home.id,
                      date,
                      occupants: Number(occupants),
                    })
                    step(0)
                    toast(l('已保存模拟申请', '体験の申込を保存', 'Saved on device'))
                    go('/me/activity')
                  }}
                >
                  {l('保存模拟申请', '端末に申込を保存', 'Save demo application')}
                </button>
              </div>
            </div>
          )}
        </Dialog>
      )}
      {kind && <Request home={home} kind={kind} close={() => open(undefined)} add={add} />}
    </>
  )
}
export function DevicePage({
  saved,
  entries,
  remove,
}: {
  saved: boolean
  entries: Entry[]
  remove: (id: string) => void
}) {
  const { lang, t, favoriteIds } = useShell(),
    c = atlasCopy(lang),
    { l } = c
  const liked = samples().homes.filter((h) => favoriteIds.has(h.id))
  const empty = saved ? !liked.length : !entries.length
  const next = entries
    .filter(
      (r): r is Extract<Entry, { kind: 'tour' }> => r.kind === 'tour' && Date.parse(r.slot) > Date.now(),
    )
    .sort((a, b) => Date.parse(a.slot) - Date.parse(b.slot))[0]
  return (
    <div className="flow">
      <h1>{saved ? c.save : l('本机记录', 'この端末の履歴', 'Local activity')}</h1>
      {saved ? (
        <p className="muted">
          {l('收藏仅保存在当前浏览器。', 'このブラウザにのみ保存されます。', 'Saved only in this browser.')}
        </p>
      ) : (
        <DemoNote />
      )}
      {empty ? (
        <Empty>
          <p>{saved ? <Heart size={26} /> : <CalendarDays size={26} />}</p>
          <p>
            {saved
              ? l(
                  '点房源上的爱心，就能在这里找到它。',
                  '気になる物件のハートを押してください。',
                  'Tap the heart on a listing to save it.',
                )
              : l(
                  '在房源详情里试试咨询或预约。',
                  '物件画面で問い合わせや内見をお試しください。',
                  'Try a demo inquiry or viewing on a listing.',
                )}
          </p>
          <SiteLink className="btn fit" href={lastMap()}>
            {c.back}
          </SiteLink>
          {saved && (
            <section className="saved-ideas">
              <h2>{l('先从这几套看起', 'まずはこの物件から', 'Start with these')}</h2>
              <Homes items={homes.slice(0, 4)} />
            </section>
          )}
        </Empty>
      ) : saved ? (
        <SavedHomes homes={liked} />
      ) : (
        <div className="sample-entries">
          {next && (
            <SiteLink className="lk-next" href={'/rent/' + next.home}>
              <small>{l('下一件事', '次の予定', 'Next')}</small>
              <b>{tokyoTime(next.slot)}</b>
              <span>
                {l('去看 ', '内見：', 'Viewing ')}
                {sampleHome(next.home)!.title} · {t(next.mode)}
              </span>
            </SiteLink>
          )}
          {entries.map((r) => {
            const h = sampleHome(r.home)!
            return (
              <article className="box flow" key={r.id}>
                <div className="head">
                  <SiteLink href={'/rent/' + h.id} className="link">
                    {r.kind === 'tour' ? <CalendarDays size={18} /> : <MessageCircle size={18} />}
                    {h.title} ·{' '}
                    {r.kind === 'form'
                      ? l('模拟申请', '申込の体験', 'Demo application')
                      : t(r.kind === 'tour' ? 'reserve' : 'inquire')}
                  </SiteLink>
                  <button
                    className="icon"
                    aria-label={l('删除本机记录', '履歴を削除', 'Remove local entry')}
                    onClick={() => remove(r.id)}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
                <p>
                  {r.kind === 'tour'
                    ? t(r.mode) + ' · ' + tokyoTime(r.slot) + ' JST'
                    : r.kind === 'form'
                      ? r.date + ' · ' + t('occupants') + ' ' + r.occupants
                      : r.message}
                </p>
                <small>
                  {l('保存于', '保存日時', 'Saved')} {tokyoTime(r.at)} JST
                </small>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
export function FeeView({ home }: { home: Property }) {
  const { lang } = useShell(),
    c = atlasCopy(lang)
  return (
    <div className="narrow flow">
      <SiteLink className="link" href={'/rent/' + home.id}>
        {c.more} · {home.title}
      </SiteLink>
      <h1>{c.details}</h1>
      <p className="sample-note">{c.readOnly}</p>
      <Costs fees={sampleCosts(home.id)} />
    </div>
  )
}
