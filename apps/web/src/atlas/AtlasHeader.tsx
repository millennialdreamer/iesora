import {
  Map as MapIcon,
  GraduationCap,
  Heart,
  MessagesSquare,
  MessageCircle,
  Globe2,
  CircleUser,
  BriefcaseBusiness,
  ChevronDown,
  Bell,
  LogOut,
} from 'lucide-react'
import { languages, type Lang } from '@iesora/shared'
import { useShell } from '../state'
import { atlasCopy } from './copy'

export function AtlasHeader({ unread }: { unread: number }) {
  const { user, t, lang, changeLang, login, logout } = useShell()
  const c = atlasCopy(lang)
  const staff = user?.role === 'admin' || user?.role === 'agent'
  const adminPath = user?.role === 'admin' ? '/admin' : '/partner'
  const toSaved = staff ? adminPath : '/me/favorites'
  const badge = unread > 0 ? <i>{unread > 99 ? '99+' : unread}</i> : null
  return (
    <header className="at-header">
      <div className="at-desktopbar">
        <a href="/" className="at-brand" title={t('home')}>
          <img src="/icon.svg" alt="" />
          <b>住晴</b> Iesora
        </a>
        <a href="/rent" className="at-current" aria-current="page">
          <MapIcon />
          {c.find}
        </a>
        <a href="/schools">{c.schools}</a>
        <a className="at-guide" href="/guide/initial-costs">
          {c.guide}
        </a>
        <div className="at-account">
          <a href={toSaved}>
            {staff ? <BriefcaseBusiness /> : <Heart />}
            {staff ? t('manage') : c.save}
          </a>
          <a href="/messages">
            <MessageCircle />
            {t('messages')}
          </a>
          <label>
            <Globe2 />
            {languages[lang]}
            <ChevronDown size={14} />
            <select
              value={lang}
              aria-label={t('language')}
              onChange={(e) => changeLang(e.target.value as Lang)}
            >
              {Object.entries(languages).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {user ? (
            <>
              <a href="/notifications" aria-label={t('notifications')}>
                <Bell />
                {badge}
              </a>
              <a href="/me" className="at-user">
                {user.nickname}
              </a>
              <button onClick={logout} title={t('logout')} aria-label={t('logout')}>
                <LogOut />
              </button>
            </>
          ) : (
            <button className="at-user" onClick={login}>
              {t('login')}
            </button>
          )}
        </div>
      </div>
      <div className="at-bottom">
        <a href="/rent" aria-current="page">
          <MapIcon />
          {c.rent}
        </a>
        <a href="/schools">
          <GraduationCap />
          {c.schools}
        </a>
        <a href={toSaved}>
          {staff ? <BriefcaseBusiness /> : <Heart />}
          {staff ? t('manage') : c.save}
        </a>
        <a href="/messages">
          <MessagesSquare />
          {t('messages')}
          {badge}
        </a>
        <a href="/me">
          <CircleUser />
          {t('me')}
        </a>
      </div>
    </header>
  )
}
