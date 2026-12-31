import { SiteLink, appPath, sitePath, siteAsset } from '../sitePaths'
import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  Globe2,
  GraduationCap,
  Heart,
  Map as MapIcon,
  NotebookText,
  Share2,
} from 'lucide-react'
import { creditNote, guideSlugs, noReviews, languages, translator, type Lang } from '@iesora/shared'
import { Context, Empty, visit, usePath, useShell, type Shell } from '../state'
import { tabStorage } from '../tabStorage'
import { atlasCopy } from '../atlas/copy'
import { AtlasCompare } from '../atlas/AtlasCompare'
import AtlasPage from '../atlas/AtlasPage'
import { Agents, Article, Schools } from '../Rentals'
import { Home, Homes } from '../Home'
import { agents, homes, sampleApi, schools } from './catalog'
import { sharePath, useDevice, lastMap } from './local'
import { DevicePage, FeeView, Listing, ShareSheet } from './interactions'
import '../styles.css'
import '../v1.css'
import '../atlas/atlas.css'
import '../finder.css'
import { ThemeButton, useTheme } from '../theme'
import './experience.css'
import '../ui.css'
import { unitId } from '../city/unitId'
import '../looks/looks.css'
import '../looks/city.css'
import '../looks/unit.css'
const City = lazy(() => import('../city/City'))
const Unit = lazy(() => import('../city/Unit'))

const noop = () => {}
function Language() {
  const { lang, t, changeLang } = useShell()
  return (
    <label className="sample-language">
      <Globe2 />
      {languages[lang]}
      <ChevronDown />
      <select value={lang} aria-label={t('language')} onChange={(e) => changeLang(e.target.value as Lang)}>
        {Object.entries(languages).map(([value, name]) => (
          <option value={value} key={value}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}
function Header({
  atlas,
  active,
  detail,
  share,
}: {
  atlas: boolean
  active: string
  detail: boolean
  share: () => void
}) {
  const { lang, favoriteIds } = useShell()
  const c = atlasCopy(lang),
    { l } = c
  const map = atlas ? '/rent' : lastMap()
  const label = l('分享', '共有', 'Share'),
    history = l('本机记录', '履歴', 'Activity')
  const demo = l('公开体验 · 虚构房源', 'デモ・架空の物件', 'Demo · Sample homes')
  const current = (key: string) => (key === active ? 'page' : undefined)
  const home = (
    <SiteLink className="at-brand" href="/">
      <img src={siteAsset('/icon.svg')} alt="" />
      <b>住晴</b> Iesora
    </SiteLink>
  )
  const shareButton = (
    <button type="button" onClick={share} className="at-user sample-share-btn">
      <Share2 />
      {label}
    </button>
  )
  return (
    <header className={'at-header sample-header' + (detail ? ' sample-listing' : '')}>
      <div className="at-desktopbar">
        {home}
        <SiteLink href={map} aria-current={current('map')} className={atlas ? 'at-current' : ''}>
          <MapIcon />
          {c.find}
        </SiteLink>
        <SiteLink href="/schools" aria-current={current('schools')}>
          {c.schools}
        </SiteLink>
        <SiteLink href="/guide/initial-costs" aria-current={current('guide')} className="at-guide">
          {c.guide}
        </SiteLink>
        <span className="sample-badge">{demo}</span>
        <div className="at-account">
          <SiteLink href="/me/favorites" aria-current={current('saved')}>
            <Heart />
            {c.save}
            {favoriteIds.size > 0 && <i>{favoriteIds.size}</i>}
          </SiteLink>
          <SiteLink href="/me" aria-current={current('records')}>
            <NotebookText />
            {history}
          </SiteLink>
          <Language />
          <ThemeButton />
          {shareButton}
        </div>
      </div>
      {!atlas && (
        <div className="sample-phone-bar">
          {home}
          <Language />
          <ThemeButton />
          {detail && shareButton}
        </div>
      )}
      {!detail && (
        <div className="at-bottom">
          <SiteLink href={map} aria-current={current('map')}>
            <MapIcon />
            {c.rent}
          </SiteLink>
          <SiteLink href="/schools" aria-current={current('schools')}>
            <GraduationCap />
            {c.schools}
          </SiteLink>
          <SiteLink href="/me/favorites" aria-current={current('saved')}>
            <Heart />
            {c.save}
            {favoriteIds.size > 0 && <i>{favoriteIds.size}</i>}
          </SiteLink>
          <SiteLink href="/me" aria-current={current('records')}>
            <NotebookText />
            {l('记录', '履歴', 'Activity')}
          </SiteLink>
          {shareButton}
        </div>
      )}
    </header>
  )
}

export function Experience() {
  const path = usePath()
  const [raw = '/', query = ''] = path.split('?')
  const page = raw.replace(/\/+$/, '') || '/'
  const [, section, id, sub] = page.split('/')
  const school = section === 'schools' && id ? schools.find((s) => s.id === id) : undefined
  const city = page === '/'
  const atlas = page === '/rent' || !!school
  const listing = section === 'rent' && id ? homes.find((h) => h.id === id) : undefined
  const agent = section === 'agents' ? agents.find((a) => a.id === id) : undefined
  const detail = !!listing && !sub
  const active = atlas
    ? 'map'
    : page === '/me/favorites'
      ? 'saved'
      : page === '/me'
        ? 'records'
        : section || ''
  const { data, save, temporary } = useDevice()
  const { lang } = data,
    t = translator(lang),
    c = atlasCopy(lang),
    { l } = c
  const [sharing, share] = useState(false)
  const [notice, say] = useState('')
  const timer = useRef<number>(undefined)
  const toast = (msg: string) => {
    clearTimeout(timer.current)
    say(msg)
    timer.current = window.setTimeout(() => say(''), 2400)
  }
  const volatile = l(
    '此浏览器限制了存储，记录仅在本页有效。',
    'このページ内でのみ保存されます。',
    'Storage unavailable. Changes last until reload.',
  )
  const favoriteIds = new Set(data.saved)
  const shell: Shell = {
    notice,
    user: null,
    api: sampleApi,
    lang,
    t,
    changeLang: (lang) => save({ lang }),
    features: { community: false, payment: false, cashback: false, stays: false },
    favoriteIds,
    requireTenant: () => false,
    revision: 0,
    login: noop,
    logout: noop,
    clear: noop,
    logged: async () => {},
    update: noop,
    refreshUser: noop,
    toast,
    toggleFavorite: async (p) => {
      const found = favoriteIds.has(p.id)
      if (found) favoriteIds.delete(p.id)
      else favoriteIds.add(p.id)
      const stored = save({ saved: [...favoriteIds] })
      toast(
        !stored
          ? volatile
          : found
            ? l('已取消收藏', '保存を解除', 'Removed from saved')
            : l('已收藏到本机', 'この端末に保存', 'Saved on this device'),
      )
    },
  }
  useEffect(() => {
    const handle = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest('a') : null
      if (
        !a ||
        e.defaultPrevented ||
        e.button !== 0 ||
        e.altKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.metaKey ||
        a.target ||
        a.hasAttribute('download') ||
        a.origin !== location.origin ||
        a.hash ||
        !a.getAttribute('href')?.startsWith('/')
      )
        return
      e.preventDefault()
      visit(a, appPath(a.pathname) + a.search)
    }
    document.addEventListener('click', handle)
    return () => {
      document.removeEventListener('click', handle)
      clearTimeout(timer.current)
    }
  }, [])
  useTheme()
  useEffect(() => {
    if (atlas) tabStorage.setItem('iesora.browse', page + (query ? '?' + query : ''))
    share(false)
  }, [atlas, page, query])
  useEffect(() => {
    if (!location.hash) window.scrollTo(0, 0)
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang
    document.title = (listing?.title ?? (page === '/compare' ? c.compareTitle : c.find)) + ' · 住晴 Iesora'
  }, [page, lang, listing])
  const content =
    page === '/home' ? (
      <Home />
    ) : atlas ? (
      <AtlasPage query={query} schoolId={school?.id} />
    ) : listing ? (
      sub === 'costs' ? (
        <FeeView home={listing} />
      ) : (
        <Listing
          key={listing.id}
          home={listing}
          add={(entry) => {
            if (!save({ entries: [entry, ...data.entries].slice(0, 100) })) toast(volatile)
          }}
        />
      )
    ) : page === '/schools' ? (
      <Schools query={query} />
    ) : page === '/compare' ? (
      <AtlasCompare query={query} />
    ) : page === '/me' || page === '/me/favorites' ? (
      <DevicePage
        saved={page === '/me/favorites'}
        entries={data.entries}
        remove={(id) => save({ entries: data.entries.filter((r) => r.id !== id) })}
      />
    ) : page === '/agents' ? (
      <Agents />
    ) : agent ? (
      <div className="flow">
        <h1>{agent.company}</h1>
        <p>
          {t('credit')} {agent.creditScore}　{t('deals')} {agent.dealCount}
        </p>
        <p className="small muted">{creditNote[lang]}</p>
        {!agent.reviewCount && <p className="note">{noReviews[lang]}</p>}
        <Homes items={homes.filter((h) => h.agentId === agent.id)} />
      </div>
    ) : (section === 'guide' && guideSlugs.includes(id ?? '')) || page === '/rental-statement' ? (
      <Article page={section!} slug={id ?? ''} />
    ) : (
      <Empty>
        <SiteLink className="link" href="/">
          {c.back}
        </SiteLink>
      </Empty>
    )
  const unit = page === '/unit' ? unitId(query) : undefined
  if (unit !== undefined)
    return (
      <Context.Provider value={shell}>
        <Suspense fallback={null}>
          <Unit key={unit} id={unit} />
        </Suspense>
      </Context.Provider>
    )
  if (city)
    return (
      <Context.Provider value={shell}>
        <Suspense fallback={null}>
          <City />
        </Suspense>
      </Context.Provider>
    )
  return (
    <Context.Provider value={shell}>
      <Header atlas={atlas} active={active} detail={detail} share={() => share(true)} />
      <main className={atlas ? 'at-main' : 'wrap sample-wrap'}>
        {!atlas && temporary && (
          <p role="status" className="sample-note">
            {volatile}
          </p>
        )}
        {content}
        {!atlas && (
          <footer className="sample-foot">
            <span>
              {l(
                '公开体验 · 房源和中介均为虚构',
                '公開デモ・すべて架空の物件と会社です',
                'Public demo · Fictional listings and agents',
              )}
            </span>
            <SiteLink href="/guide/initial-costs">{c.guide}</SiteLink>
            <SiteLink href="/agents">{t('agents')}</SiteLink>
          </footer>
        )}
      </main>
      {sharing && (
        <ShareSheet url={location.origin + sitePath(sharePath(page, query))} close={() => share(false)} />
      )}
      {notice && (
        <output className="toast" aria-live="polite">
          {notice}
        </output>
      )}
    </Context.Provider>
  )
}
