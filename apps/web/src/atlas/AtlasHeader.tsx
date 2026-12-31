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
import { ThemeButton } from '../theme'
import { atlasCopy } from './copy'

export function AtlasHeader({
  unread,
  page,
  finder,
  booking,
}: {
  unread: number
  page: string
  finder: boolean
  booking: boolean
}) {
  const { user, t, lang, changeLang, login, logout } = useShell()
  const c = atlasCopy(lang)
  const staff = user?.role === 'admin' || user?.role === 'agent'
  const adminPath = user?.role === 'admin' ? '/admin' : '/partner'
  const toSaved = staff ? adminPath : '/me/favorites'
  const saved = page === 'me' && location.pathname.endsWith('/favorites')
  const active = saved ? 'saved' : page
  const current = (key: string) =>
    active === key ? { className: 'at-current', 'aria-current': 'page' as const } : {}
  const badge = unread > 0 ? <i>{unread > 99 ? '99+' : unread}</i> : null
  const language = (
    <label>
      <Globe2 />
      {languages[lang]}
      <ChevronDown size={14} />
      <select value={lang} aria-label={t('language')} onChange={(e) => changeLang(e.target.value as Lang)}>
        {Object.entries(languages).map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
  const brand = (
    <a href="/" className="at-brand" title={t('home')}>
      <img src="/icon.svg" alt="" />
      <b>住晴</b> Iesora
    </a>
  )
  return (
    <header className={'at-header' + (finder ? '' : ' at-page')}>
      <div className="at-desktopbar">
        {brand}
        <a href="/rent" {...current('rent')}>
          <MapIcon />
          {c.find}
        </a>
        <a href="/schools" {...current('schools')}>
          {c.schools}
        </a>
        <a href="/guide/initial-costs" {...current('guide')} data-guide>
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
          {language}
          <ThemeButton />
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
      {!finder && (
        <div className="at-phonebar">
          {brand}
          <div>
            {language}
            <ThemeButton />
            {user ? (
              <a href="/notifications" aria-label={t('notifications')}>
                <Bell size={19} />
                {badge}
              </a>
            ) : (
              <button type="button" className="at-login" onClick={login}>
                {t('login')}
              </button>
            )}
          </div>
        </div>
      )}
      {!booking && (
        <div className="at-bottom">
          <a href="/rent" {...current('rent')}>
            <MapIcon />
            {c.rent}
          </a>
          <a href="/schools" {...current('schools')}>
            <GraduationCap />
            {c.schools}
          </a>
          <a href={toSaved} {...current('saved')}>
            {staff ? <BriefcaseBusiness /> : <Heart />}
            {staff ? t('manage') : c.save}
          </a>
          <a href="/messages" {...current('messages')}>
            <MessagesSquare />
            {t('messages')}
            {badge}
          </a>
          <a href="/me" {...current('me')}>
            <CircleUser />
            {t('me')}
          </a>
        </div>
      )}
    </header>
  )
}
