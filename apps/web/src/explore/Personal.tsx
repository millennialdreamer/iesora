import {
  Bell,
  BookOpen,
  Calendar,
  ChevronRight,
  Clock,
  FileCheck,
  Flag,
  GraduationCap,
  Heart,
  MapPin,
  MessageCircle,
  Settings,
  SlidersHorizontal,
  UserRound,
  Users,
} from 'lucide-react'
import { pick, upcoming, yen } from '@iesora/shared'
import { SiteLink } from '../sitePaths'
import { useShell, useData, Loading } from '../state'
import { PreviewArt } from '../atlas/AtlasCard'

export function Personal() {
  const { api, user, t, lang, login, logout } = useShell(),
    l = pick(lang)
  const data = useData('private-dashboard-' + user?.id, async (a) =>
    user?.role === 'student' ? Promise.all([a.personalJourney(), a.favorites()]) : null,
  )
  const [journey, favorites] = data.data ?? [{ inquiries: [], applications: [], viewings: [] }, []]
  const { event, viewings, applications } = upcoming(journey, lang)
  const links = [
    ['/me/history', Clock, l('浏览记录', '閲覧履歴', 'History')],
    ['/?filters=1', SlidersHorizontal, l('找房偏好', '条件の設定', 'Preferences')],
    ['/me/inquiries', MessageCircle, t('inquiries')],
    ['/me/viewings', Calendar, t('viewings')],
    ['/me/leases', FileCheck, l('申请与签约', '申込と契約', 'Applications & contracts')],
    ['/notifications', Bell, t('notifications')],
    ['/schools', GraduationCap, l('校园找房', '学校から探す', 'Campus search')],

    ['/home', BookOpen, t('news')],
  ] as const
  const more = [
    ['/me/searches', Bell, t('searches')],
    ['/me/roommates', Users, t('roommates')],
    ['/me/prepare', BookOpen, t('prepare')],
    ['/agents', Users, t('agents')],
    ['/agent/apply', UserRound, t('agentApply')],
    ['/me/reports', Flag, t('reports')],
  ] as const
  return (
    <section className="iv-layout iv-personal">
      <div className="iv-who">
        {user?.avatarUrl ? (
          <img src={api.asset(user.avatarUrl)} alt="" />
        ) : (
          <span>
            <UserRound size={28} />
          </span>
        )}
        <div>
          {user ? (
            <SiteLink href="/me/edit">
              <h1>{user.nickname}</h1>
              {t('profile')} <ChevronRight size={14} />
            </SiteLink>
          ) : (
            <button className="iv-more" onClick={login}>
              {l('登录以同步收藏和进度', 'ログインして保存', 'Sign in to sync saved homes')}
            </button>
          )}
        </div>
        {user && (
          <SiteLink aria-label={t('settings')} href="/settings">
            <Settings />
          </SiteLink>
        )}
      </div>
      {data.error && <Loading {...data} />}
      {user && (
        <div className="iv-counters">
          {(
            [
              ['favorites', favorites.length, l('收藏', '保存', 'Saved')],
              ['viewings', viewings, l('预约', '内見', 'Visits')],
              ['leases', applications, l('申请中', '申込中', 'Applying')],
            ] as const
          ).map(([sub, count, label]) => (
            <SiteLink key={sub} href={'/me/' + sub}>
              <strong>{data.data ? count : '—'}</strong>
              {label}
            </SiteLink>
          ))}
        </div>
      )}
      {event && (
        <section className="iv-next">
          <p>{event.title}</p>
          <h2>{event.property.title}</h2>
          <div>
            <SiteLink href={'/me/' + event.section + (event.id ? '/' + event.id : '')}>
              {l('查看进度', '状況を見る', 'Details')} <ChevronRight size={16} />
            </SiteLink>
            {event.section === 'viewings' && (
              <SiteLink href={'/explore?visit=1&focus=' + event.property.id}>
                <MapPin size={16} />
                {t('map')}
              </SiteLink>
            )}
            {event.thread && (
              <SiteLink href={'/messages/' + event.thread}>
                <MessageCircle size={16} />
                {t('messages')}
              </SiteLink>
            )}
          </div>
        </section>
      )}
      <div className="iv-under">
        <h2>{t('favorites')}</h2>
        <SiteLink href="/me/favorites" className="iv-more">
          {l('查看全部', 'すべて', 'See all')} <ChevronRight size={17} />
        </SiteLink>
      </div>
      {favorites.length ? (
        <div className="iv-likes">
          {favorites.slice(0, 6).map((p) => (
            <SiteLink key={p.id} href={'/rent/' + p.id}>
              <PreviewArt p={p} />
              <b>{p.title}</b>
              <span>{yen(p.monthly)}</span>
            </SiteLink>
          ))}
        </div>
      ) : (
        <SiteLink className="iv-wish" href="/">
          <Heart size={23} />
          {l(
            '从首页收藏好房，在这里和地图里都能找到。',
            '保存した部屋をここや地図で確認できます。',
            'Save homes to see them here and on your map.',
          )}
          <ChevronRight size={17} />
        </SiteLink>
      )}
      <div className="iv-options">
        {links
          .filter(([path]) => user || ['/me/history', '/?filters=1', '/schools', '/home'].includes(path))
          .map(([path, Icon, label]) => (
            <SiteLink key={path} href={path}>
              <Icon size={19} />
              {label}
              <ChevronRight size={17} />
            </SiteLink>
          ))}
      </div>
      {user && (
        <details>
          <summary>{l('更多服务', 'その他のサービス', 'More services')}</summary>
          <div className="iv-options">
            {more.map(([url, Icon, name]) => (
              <SiteLink href={url} key={url}>
                <Icon size={19} />
                {name}
                <ChevronRight size={15} />
              </SiteLink>
            ))}
          </div>
        </details>
      )}
      {!!user && (
        <button className="iv-more" onClick={logout}>
          {t('logout')}
        </button>
      )}
    </section>
  )
}
