import { useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Clock,
  GraduationCap,
  Heart,
  MessageCircle,
  UserRound,
} from 'lucide-react'
import { operationKey, pick, tokyoTime, yen } from '@iesora/shared'
import { PreviewArt } from '../atlas/AtlasCard'
import { SiteLink } from '../sitePaths'
import { useShell } from '../state'
import { sampleHome } from './catalog'
import type { Entry } from './local'

function Note() {
  const { lang } = useShell()
  return (
    <p className="sample-note">
      {pick(lang)(
        '本机演示 · 不会发送给中介，无需填写个人信息。',
        '端末内のデモです。会社には送信されません。',
        'Local demo only. Nothing goes to an agent. Please omit personal details.',
      )}
    </p>
  )
}
export function DemoPersonal({ entries }: { entries: Entry[] }) {
  const { favoriteIds, t, lang } = useShell(),
    l = pick(lang)
  const visits = entries
    .filter(
      (v): v is Extract<Entry, { kind: 'tour' }> => v.kind === 'tour' && Date.parse(v.slot) > Date.now(),
    )
    .sort((a, b) => Date.parse(a.slot) - Date.parse(b.slot))
  const next = visits[0],
    forms = entries.filter((v) => v.kind === 'form')
  const links = [
    ['/me/activity', Clock, l('本机记录', '端末の履歴', 'Local activity')],
    ['/messages', MessageCircle, t('messages')],
    ['/me/history', Clock, l('浏览记录', '閲覧履歴', 'History')],
    ['/schools', GraduationCap, l('校园找房', '学校から探す', 'Campus search')],
    ['/home', BookOpen, t('news')],
    ['/guide/initial-costs', BookOpen, l('入住费用指南', '初期費用ガイド', 'Guide to costs')],
  ] as const
  return (
    <section className="iv-layout iv-personal">
      <div className="iv-who">
        <span>
          <UserRound />
        </span>
        <div>
          <h1>{l('我的住晴', 'マイページ', 'My Iesora')}</h1>
          {l('公开体验 · 数据只保存在本设备', '体験版・この端末にのみ保存', 'Demo · Stored on this device')}
        </div>
      </div>
      <div className="iv-counters">
        {[
          ['/me/favorites', favoriteIds.size, t('favorites')],
          ['/me/activity', visits.length, t('viewings')],
          ['/me/activity', forms.length, l('模拟申请', '申込の体験', 'Applications')],
        ].map(([href, count, label]) => (
          <SiteLink key={label} href={String(href)}>
            <strong>{count}</strong>
            {label}
          </SiteLink>
        ))}
      </div>
      {next && (
        <div className="iv-next">
          <p>
            {l('模拟预约', '内見の体験', 'Sample visit')} · {tokyoTime(next.slot)} JST
          </p>
          <h2>{sampleHome(next.home)?.title}</h2>
          <div>
            <SiteLink href={'/explore?visit=1&focus=' + next.home}>{t('map')}</SiteLink>
            <SiteLink href="/me/activity">{t('detailsLink')}</SiteLink>
          </div>
        </div>
      )}
      <div className="iv-under">
        <h2>{t('favorites')}</h2>
        <SiteLink href="/me/favorites" className="iv-more">
          {l('查看全部', 'すべて', 'See all')}
          <ChevronRight size={17} />
        </SiteLink>
      </div>
      {favoriteIds.size ? (
        <div className="iv-likes">
          {[...favoriteIds].slice(0, 6).map((id) => {
            const p = sampleHome(id)
            return p ? (
              <SiteLink key={id} href={'/rent/' + id}>
                <PreviewArt p={p} />
                <b>{p.title}</b>
                <span>{yen(p.monthly)}</span>
              </SiteLink>
            ) : null
          })}
        </div>
      ) : (
        <SiteLink className="iv-wish" href="/">
          <Heart />
          {l(
            '收藏后，就能从这里和地图上找到它。',
            '保存した部屋はここや地図に表示されます。',
            'Save a home to see it here and on your map.',
          )}
          <ChevronRight />
        </SiteLink>
      )}
      <div className="iv-options">
        {links.map(([url, Icon, label]) => (
          <SiteLink key={url} href={url}>
            <Icon size={19} />
            {label}
            <ChevronRight size={16} />
          </SiteLink>
        ))}
      </div>
    </section>
  )
}
export function DemoInbox({
  entries,
  id,
  save,
}: {
  entries: Entry[]
  id: string | null
  save: (e: Entry[]) => void
}) {
  const { lang, t } = useShell(),
    l = pick(lang)
  const [body, write] = useState('')
  const home = id ? sampleHome(id) : null
  const rooms = [...new Set(entries.map((e) => e.home))]
  return (
    <div className="im-shell flow">
      <div className="head">
        {home && (
          <SiteLink href="/messages" aria-label={t('back')}>
            <ArrowLeft />
          </SiteLink>
        )}
        <h1>{home ? home.agent.company : t('messages')}</h1>
      </div>
      <Note />
      {home ? (
        <>
          <SiteLink className="iv-more" href={'/rent/' + home.id}>
            {home.title} · {yen(home.monthly)}
          </SiteLink>
          <div className="im-stream">
            {entries
              .filter((x) => x.home === id)
              .reverse()
              .map((r) => (
                <div key={r.id} className="im-bubble im-mine">
                  <div>
                    {r.kind === 'tour'
                      ? t(r.mode) + ' · ' + tokyoTime(r.slot) + ' JST'
                      : r.kind === 'form'
                        ? l('模拟申请', '申込の体験', 'Demo application') + ' · ' + r.date
                        : r.message}
                  </div>
                  <small>{tokyoTime(r.at)}</small>
                </div>
              ))}
          </div>
          <form
            className="im-compose"
            onSubmit={(e) => {
              e.preventDefault()
              if (!body.trim()) return
              save([
                {
                  id: operationKey(),
                  kind: 'question',
                  home: home.id,
                  at: new Date().toISOString(),
                  message: body.trim(),
                },
                ...entries,
              ])
              write('')
            }}
          >
            <textarea
              aria-label={t('messages')}
              value={body}
              onChange={(e) => write(e.target.value)}
              maxLength={500}
              autoComplete="off"
              placeholder={l('模拟留言，仅本机可见', '端末だけのメモ', 'Local demo message')}
            />
            <button className="iv-primary" disabled={!body.trim()}>
              {l('保存', '保存', 'Save')}
            </button>
          </form>
        </>
      ) : rooms.length ? (
        rooms.map((key) => {
          const p = sampleHome(key)!
          const recent = entries.find((r) => r.home === key)!
          return (
            <SiteLink className="im-peer" key={key} href={'/messages?home=' + key}>
              <span>{p.agent.company[0]}</span>
              <div>
                <h3>{p.agent.company}</h3>
                <b>{p.title}</b>
                <p>
                  {recent.kind === 'question'
                    ? recent.message
                    : recent.kind === 'form'
                      ? recent.date
                      : tokyoTime(recent.slot)}
                </p>
              </div>
              <ChevronRight />
            </SiteLink>
          )
        })
      ) : (
        <div className="iv-zero">
          <MessageCircle />
          <h3>{l('还没有模拟咨询', '問い合わせなし', 'No demo conversations')}</h3>
          <SiteLink href="/" className="iv-more">
            {t('browse')}
          </SiteLink>
        </div>
      )}
    </div>
  )
}
