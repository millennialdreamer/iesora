import { SiteLink, appPath, sitePath } from '../sitePaths'
import { Suspense, lazy, useEffect, useRef, useState, useMemo } from 'react'
import { Share2 } from 'lucide-react'
import { creditNote, guideSlugs, noReviews, translator } from '@iesora/shared'
import { Header } from '../explore/Header'
import { Explore } from '../explore/Explore'
import { DemoInbox, DemoPersonal } from './Demo'
import { Context, Empty, visit, usePath, type Shell } from '../state'
import { tabStorage } from '../tabStorage'
import { atlasCopy } from '../atlas/copy'
import { AtlasCompare } from '../atlas/AtlasCompare'
import AtlasPage from '../atlas/AtlasPage'
import { Agents, Article, Schools } from '../Rentals'
import { Home, Homes } from '../Home'
import { agents, samples, sampleApi, schools, sampleHome } from './catalog'
import { sharePath, useDevice } from './local'
import { DevicePage, FeeView, Listing, ShareSheet } from './interactions'
import '../styles.css'
import '../v1.css'
import '../atlas/atlas.css'
import '../finder.css'
import { useTheme } from '../theme'
import './experience.css'
import '../ui.css'
import { unitId } from '../city/unitId'
import '../looks/looks.css'
import '../looks/city.css'
import '../looks/unit.css'
import '../explore/iesora.css'
import '../explore/messages.css'
const CityEntry = lazy(() => import('../city/CityEntry'))
const Unit = lazy(() => import('../city/UnitEntry'))

const noop = () => {}
export function Experience() {
  const path = usePath()
  const [raw = '/', query = ''] = path.split('?')
  const route = raw.replace(/\/+$/, '') || '/'
  const params = new URLSearchParams(query)
  const pick = params.get('id')
  const page =
    route === '/listing' && pick && sampleHome(pick)
      ? '/rent/' + pick + (params.has('fees') ? '/costs' : '')
      : route
  const [, section, id, sub] = page.split('/')
  const school = section === 'schools' && id ? schools.find((s) => s.id === id) : undefined
  const city = page === '/city' || (page === '/' && location.hash.length > 1)
  const atlas = page === '/rent' || !!school
  const listing = section === 'rent' && id ? sampleHome(id) : undefined
  const agent = section === 'agents' ? agents.find((a) => a.id === id) : undefined
  const detail = !!listing && !sub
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
  const favoriteIds = useMemo(() => new Set(data.saved), [data.saved])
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
      const next = new Set(favoriteIds)
      if (found) next.delete(p.id)
      else next.add(p.id)
      const stored = save({ saved: [...next] })
      toast(
        !stored
          ? volatile
          : found
            ? l('已取消收藏', '保存を解除', 'Removed from saved')
            : l('已收藏到本机', 'この端末に保存', 'Saved on this device'),
      )
      return stored && !found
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
    if (atlas || ['/', '/explore', '/me/history', '/me/favorites'].includes(page))
      tabStorage.setItem('iesora.browse', page + (query ? '?' + query : ''))
    share(false)
  }, [atlas, page, query])
  useEffect(() => {
    if (!location.hash) window.scrollTo(0, 0)
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang
    document.title =
      (listing?.title ?? (page === '/compare' ? c.compareTitle : c.find)) + ' · 住晴 Iesora 3.1'
  }, [page, lang, listing])
  const content =
    page === '/' || page === '/explore' || page === '/me/favorites' || page === '/me/history' ? (
      <Explore
        page={
          page === '/'
            ? 'home'
            : page === '/explore'
              ? 'explore'
              : page === '/me/history'
                ? 'history'
                : 'favorites'
        }
        query={query}
      />
    ) : page === '/me' ? (
      <DemoPersonal entries={data.entries} />
    ) : page === '/messages' ? (
      <DemoInbox
        entries={data.entries}
        id={params.get('home')}
        save={(entries) => {
          if (!save({ entries: entries.slice(0, 100) })) toast(volatile)
        }}
      />
    ) : page === '/home' ? (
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
            const rest =
              entry.kind === 'question'
                ? data.entries
                : data.entries.filter((r) => r.kind !== entry.kind || r.home !== entry.home)
            if (!save({ entries: [entry, ...rest].slice(0, 100) })) toast(volatile)
          }}
        />
      )
    ) : page === '/schools' ? (
      <Schools query={query} />
    ) : page === '/compare' ? (
      <AtlasCompare query={query} />
    ) : page === '/me/activity' ? (
      <DevicePage
        saved={false}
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
        <Homes items={samples().homes.filter((h) => h.agentId === agent.id)} />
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
          <CityEntry />
        </Suspense>
      </Context.Provider>
    )
  return (
    <Context.Provider value={shell}>
      <Header
        preview
        page={section ?? ''}
        detail={detail || atlas}
        account={
          <button
            type="button"
            className="iv-share"
            aria-label={l('分享', '共有', 'Share')}
            onClick={() => share(true)}
          >
            <Share2 size={18} />
          </button>
        }
      />
      <main className={atlas ? 'at-main' : page === '/explore' ? 'iv-mapmain' : 'wrap sample-wrap iv-main'}>
        {!atlas && page !== '/explore' && temporary && (
          <p role="status" className="sample-note">
            {volatile}
          </p>
        )}
        {content}
        {!atlas && page !== '/explore' && (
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
