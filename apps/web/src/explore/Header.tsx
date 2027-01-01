import { type ReactNode } from 'react'
import { CloudSun, House, Map, MessagesSquare, UserRound, Globe, Heart } from 'lucide-react'
import { languages, pick, type Lang } from '@iesora/shared'
import { useShell } from '../state'
import { SiteLink } from '../sitePaths'
import { ThemeButton } from '../theme'

export function Header({
  page,
  unread = 0,
  detail = false,
  account,
  preview = false,
}: {
  page: string
  unread?: number
  detail?: boolean
  account?: ReactNode
  preview?: boolean
}) {
  const { lang, t, changeLang } = useShell(),
    l = pick(lang)
  const active =
    page === 'explore' || page === 'rent' || page === 'schools'
      ? 'explore'
      : page === 'messages' || page === 'notifications'
        ? 'messages'
        : page === 'me' || page === 'settings'
          ? 'me'
          : ''
  const links = [
    ['', House, l('首页', 'ホーム', 'Home')],
    ['explore', Map, l('地图', '地図', 'Map')],
    ['messages', MessagesSquare, t('messages')],
    ['me', UserRound, l('我的', 'マイページ', 'Me')],
  ] as const
  return (
    <header className={'iv-nav' + (detail ? ' iv-detail' : '') + (page === 'explore' ? ' iv-mapnav' : '')}>
      <div className="iv-navinner">
        <SiteLink className="iv-brand" href="/">
          <CloudSun size={29} strokeWidth={2.5} />
          <b>住晴</b> Iesora
        </SiteLink>
        <nav aria-label={l('主导航', 'ナビゲーション', 'Main navigation')}>
          {links.map(([key, Icon, label]) => (
            <SiteLink key={key} href={'/' + key} aria-current={key === active ? 'page' : undefined}>
              <Icon size={21} strokeWidth={active === key ? 2.4 : 1.8} />
              {label}
              {key === 'messages' && unread > 0 && <i>{unread > 99 ? '99+' : unread}</i>}
            </SiteLink>
          ))}
        </nav>
        <div className="iv-actions">
          {preview ? <small className="iv-preview">{l('公开体验', '体験版', 'Demo')}</small> : null}
          <SiteLink href="/me/favorites" aria-label={t('favorites')} className="iv-save-link">
            <Heart size={19} />
          </SiteLink>
          <label className="iv-language">
            <Globe size={19} />
            <span>{languages[lang]}</span>
            <select
              aria-label={t('language')}
              value={lang}
              onChange={(e) => changeLang(e.target.value as Lang)}
            >
              {Object.entries(languages).map(([code, title]) => (
                <option value={code} key={code}>
                  {title}
                </option>
              ))}
            </select>
          </label>
          <ThemeButton />
          {account}
        </div>
      </div>
    </header>
  )
}
