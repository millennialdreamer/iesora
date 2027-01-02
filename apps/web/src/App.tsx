import { useEffect, useState, useCallback, useMemo, useRef, lazy, Suspense } from 'react'
import {
  Globe2,
  LogIn,
  LogOut,
  CircleUser,
  House,
  Compass,
  MessagesSquare,
  BriefcaseBusiness,
  GraduationCap,
  Bell,
} from 'lucide-react'
import {
  languages,
  translator,
  createApi,
  errorMessage,
  safeReturnTo,
  type Lang,
  type User,
  type Features,
  type Session,
  type Property,
} from '@iesora/shared'
import {
  Context,
  publicApi,
  apiBase,
  Empty,
  useShell,
  usePath,
  go,
  visit,
  Loading,
  type Shell,
} from './state'
import { Home, Community } from './Home'
import { Header as ExploreHeader } from './explore/Header'
import { Explore } from './explore/Explore'
import { Personal } from './explore/Personal'
import { AtlasCompare } from './atlas/AtlasCompare'
import { Schools, AgentProfile, Agents, Article } from './Rentals'
import { Login } from './Login'
import { Detail, MapOnly, CostPage, ApplyPage } from './Detail'
import { Account, Profile, AgentForm, Settings } from './Account'
import { SharedPage } from './Shared'
import { Messages, Notifications } from './Messages'
import { useTheme } from './theme'
import './styles.css'
import './v1.css'
import './atlas/atlas.css'
import './finder.css'
import './ui.css'
import './looks/looks.css'
import './looks/city.css'
import './looks/unit.css'
import { unitId } from './city/unitId'
import './explore/iesora.css'
const CityEntry = lazy(() => import('./city/CityEntry'))
const Unit = lazy(() => import('./city/UnitEntry'))
const Rentals = lazy(() => import('./atlas/AtlasPage'))
const Workspace = lazy(() => import('./Workspace'))
const Lease = lazy(() => import('./Lease'))
const none: Features = { stays: false, community: false, payment: false, cashback: false }
const validLang = (v: string | null): Lang => (v && Object.hasOwn(languages, v) ? (v as Lang) : 'zh')
const tokenKey = 'iesora.v1.access'
const loginHint = 'iesora.v1.session'
function Header({ page, atlas }: { page: string; atlas: boolean }) {
  const { t, lang, user, changeLang, login, logout, revision, api } = useShell()
  const [unread, count] = useState(0)
  useEffect(() => {
    let current = true
    if (!user) {
      count(0)
      return
    }
    const sync = () => {
      if (!document.hidden)
        api
          .get<{ count: number }>('/notifications/unread-count')
          .then((r) => {
            if (current) count(r.count)
          })
          .catch(() => {})
    }
    sync()
    const timer = setInterval(sync, 30000)
    return () => {
      current = false
      clearInterval(timer)
    }
  }, [user, api, revision])
  const staff = user?.role === 'agent' || user?.role === 'admin'
  if (page !== 'partner' && page !== 'admin')
    return (
      <ExploreHeader
        page={page}
        unread={unread}
        detail={
          atlas ||
          (/^\/rent\/[^/]+$/.test(location.pathname) && !staff) ||
          /^\/messages\/.+/.test(location.pathname)
        }
        account={
          staff ? (
            <a className="iv-action" href={user.role === 'admin' ? '/admin' : '/partner'}>
              {t('manage')}
            </a>
          ) : !user ? (
            <button className="iv-action" onClick={login}>
              {t('login')}
            </button>
          ) : (
            <a className="iv-action" href="/notifications" aria-label={t('notifications')}>
              <Bell size={18} />
            </a>
          )
        }
      />
    )
  const nav = [
    ['/', 'home', Compass],
    ['/rent', 'rentals', House],
    staff
      ? ([user.role === 'admin' ? '/admin' : '/partner', 'manage', BriefcaseBusiness] as const)
      : (['/schools', 'schools', GraduationCap] as const),
    ['/messages', 'messages', MessagesSquare],
    ['/me', 'me', CircleUser],
  ] as const
  return (
    <header
      className={'topbar' + (/^\/rent\/[^/]+$/.test(location.pathname) && !staff ? ' contact-mode' : '')}
    >
      <div className="wrap barinner">
        <a className="brand" href="/">
          <img src="/icon.svg" width={39} height={39} alt="" />
          <b>住晴</b>
          <span>Iesora</span>
        </a>
        <nav>
          {nav.map(([href, label, Icon]) => (
            <a href={href} key={href} aria-current={'/' + page === href ? 'page' : undefined}>
              <Icon size={20} />
              {t(label)}
            </a>
          ))}
        </nav>
        <div className="utilities">
          <label className="language">
            <Globe2 size={18} />
            <select
              aria-label={t('language')}
              value={lang}
              onChange={(e) => changeLang(validLang(e.target.value))}
            >
              {Object.entries(languages).map(([id, label]) => (
                <option value={id} key={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {user ? (
            <>
              <a className="icon notify-link" href="/notifications" aria-label={t('notifications')}>
                <Bell size={20} />
                {unread > 0 && <span className="badge">{unread}</span>}
              </a>
              <a className="userbutton" href="/me" title={user.nickname}>
                {user.avatarUrl ? (
                  <img src={api.asset(user.avatarUrl)} alt="" />
                ) : (
                  <span>{user.nickname[0]}</span>
                )}
                <b>{user.nickname}</b>
              </a>
              <button type="button" className="icon exit" onClick={logout} aria-label={t('logout')}>
                <LogOut size={18} />
              </button>
            </>
          ) : (
            <button type="button" className="btn compact" onClick={login}>
              <LogIn size={16} />
              {t('login')}
            </button>
          )}
        </div>
      </div>
    </header>
  )
}
function RedirectLogin() {
  const { login, t } = useShell()
  useEffect(() => {
    login()
  }, [login])
  return <Empty>{t('needLogin')}</Empty>
}
function Page({ path, query }: { path: string; query: string }) {
  const { user, t, features } = useShell()
  const [page = '', sub = '', id = '', action = ''] = path.split('/')
  if (!page || page === 'explore')
    return <Explore page={page === 'explore' ? 'explore' : 'home'} query={query} />
  if (path === 'me/history') return <Explore page="history" query={query} />
  if (path === 'me' && (!user || user.role === 'student')) return <Personal />
  if (path === 'me/favorites' && user?.role === 'student') return <Explore page="favorites" query={query} />
  if (page === 'home') return <Home />
  if (page === 'shared' && sub) return <SharedPage key={sub} id={sub} />
  if (page === 'compare') return <AtlasCompare query={query} />
  if (path === 'me/stays' || path.startsWith('me/stays/'))
    return (
      <Empty>
        <h1>404</h1>
        <p>{t('missing')}</p>
      </Empty>
    )
  if (page === 'rent' && !sub) return <Rentals query={query} />
  if (page === 'rent' && sub && !id) return <Detail key={sub} id={sub} />
  if (page === 'rent' && id === 'costs') return <CostPage id={sub} />
  if (page === 'schools') return sub ? <Rentals query={query} schoolId={sub} /> : <Schools query={query} />
  if (page === 'agents') return sub ? <AgentProfile id={sub} /> : <Agents />
  if (['terms', 'privacy', 'rental-statement', 'guide'].includes(page))
    return <Article page={page} slug={sub} />
  if (page === 'login') return <Login />
  if (page === 'community' && features.community) return <Community />
  if (
    !user &&
    (['me', 'settings', 'notifications', 'messages', 'onboarding', 'partner', 'admin'].includes(page) ||
      path === 'agent/apply' ||
      (page === 'rent' && id === 'apply'))
  )
    return <RedirectLogin />
  if (user) {
    if (page === 'onboarding' || path === 'me/edit') return <Profile first={page === 'onboarding'} />
    if (path === 'agent/apply') return <AgentForm />
    if (page === 'settings') return <Settings />
    if (page === 'notifications') return <Notifications />
    if (page === 'messages') return <Messages id={sub} key={sub} />
    if (page === 'rent' && id === 'apply' && user.role === 'student') return <ApplyPage id={sub} />
    if (page === 'me' && sub === 'leases' && id && user.role === 'student') return <Lease id={id} />
    if (page === 'me') return <Account key={sub} tab={sub} />
    if (
      (page === 'partner' && user.role === 'agent' && user.agent?.verifyStatus === 'approved') ||
      (page === 'admin' && user.role === 'admin')
    )
      return <Workspace key={path} side={page} tab={sub} id={id} action={action} />
  }
  return (
    <Empty>
      <h1>404</h1>
      <p>{t('missing')}</p>
      <a className="link" href="/">
        {t('home')}
      </a>
    </Empty>
  )
}
export function App() {
  const url = usePath()
  const [path = '', query = ''] = url.slice(1).split('?')
  const [page = '', sub = ''] = path.split('/')
  const atlas = (page === 'rent' && !sub) || (page === 'schools' && !!sub)
  const unit = page === 'unit' ? unitId(query) : undefined
  const [session, setSession] = useState(() => sessionStorage.getItem(tokenKey))
  const [user, setUser] = useState<User | null>(null)
  const [loading, load] = useState(!!session || !!localStorage.getItem(loginHint))
  const [lang, setLang] = useState(() => validLang(localStorage.getItem('iesora.lang')))
  const [notice, setNotice] = useState('')
  const [features, setFeatures] = useState(none)
  const [revision, rev] = useState(0)
  const [favoriteIds, favorites] = useState(new Set<string>())
  const pending = useRef(new Set<string>())
  const t = translator(lang)
  useTheme()
  const timer = useRef<number>(undefined)
  const toast = useCallback((s: string) => {
    setNotice(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setNotice(''), 4400)
  }, [])
  const clear = useCallback(() => {
    sessionStorage.removeItem(tokenKey)
    localStorage.removeItem(loginHint)
    setSession(null)
    setUser(null)
    favorites(new Set())
    load(false)
  }, [])
  const api = useMemo(
    () =>
      createApi(
        apiBase,
        session,
        () => {
          if (sessionStorage.getItem(tokenKey) === session) clear()
        },
        (next) => sessionStorage.setItem(tokenKey, next),
      ),
    [session, clear],
  )
  const login = useCallback(
    () => go('/login?returnTo=' + encodeURIComponent(location.pathname + location.search)),
    [],
  )
  const update = useCallback(() => rev((n) => n + 1), [])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => {
    const handle = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      const link = e.target instanceof Element ? e.target.closest('a') : null
      if (
        !link ||
        link.origin !== location.origin ||
        link.target ||
        link.hasAttribute('download') ||
        link.pathname.startsWith('/api/') ||
        link.hash
      )
        return
      e.preventDefault()
      // Keep the visited card for both browser Back and the explicit return link.
      const detail = /^\/rent\/([\da-f-]{36})$/i.exec(link.pathname)
      if (detail && /^(?:\/rent|\/schools\/[\da-f-]{36})$/i.test(location.pathname)) {
        const back = new URL(location.href)
        back.searchParams.set('pick', detail[1]!)
        const path = back.pathname + back.search
        history.replaceState(history.state, '', path)
        sessionStorage.setItem('iesora.browse', path)
      }
      visit(link, link.pathname + link.search)
    }
    document.addEventListener('click', handle)
    return () => document.removeEventListener('click', handle)
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang
    localStorage.setItem('iesora.lang', lang)
  }, [lang])
  useEffect(() => {
    window.scrollTo(0, 0)
    if (
      page === '' ||
      page === 'explore' ||
      path === 'me/favorites' ||
      path === 'me/history' ||
      (page === 'rent' && !sub) ||
      page === 'schools'
    )
      sessionStorage.setItem('iesora.browse', url)
    document.title =
      '住晴 Iesora · ' + (page === 'rent' ? t('rentals') : page === 'schools' ? t('schools') : t('stay'))
  }, [url, lang])
  useEffect(() => {
    let active = true
    publicApi
      .features()
      .then((f) => {
        if (active) setFeatures(f)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [revision])
  useEffect(() => {
    if (!loading) return
    let active = true
    const init = async () => {
      try {
        if (!session) await api.renew()
        const u = await api.me()
        if (active) {
          setUser(u)
          setLang(u.locale)
          setSession(sessionStorage.getItem(tokenKey))
        }
      } catch {
        if (active) clear()
      } finally {
        if (active) load(false)
      }
    }
    void init()
    return () => {
      active = false
    }
  }, [api, loading, session, clear])
  useEffect(() => {
    if (!user) return
    let active = true
    if (user.role === 'student')
      api
        .favorites()
        .then((rows) => {
          if (active) favorites(new Set(rows.map((p) => p.id)))
        })
        .catch(() => {})
    const sync = () => {
      if (!document.hidden)
        api
          .me()
          .then((u) => {
            if (active) {
              setUser(u)
              update()
            }
          })
          .catch(() => {})
    }
    window.addEventListener('focus', sync)
    return () => {
      active = false
      window.removeEventListener('focus', sync)
    }
  }, [api, user?.id, user?.role, revision, update])
  const logout = () => {
    void api
      .post('/auth/logout')
      .catch(() => {})
      .finally(() => {
        clear()
        go('/')
      })
  }
  const refreshUser = (u: User) => {
    setUser((prev) => ({ ...u, agent: u.agent === undefined ? prev?.agent : u.agent }))
    setLang(u.locale)
  }
  const changeLang = (value: Lang) => {
    setLang(value)
    if (user)
      api
        .saveProfile({ locale: value })
        .then(refreshUser)
        .catch((e) => toast(errorMessage(e, lang)))
  }
  async function logged(s: Session) {
    const client = createApi(apiBase, s.accessToken)
    const person = await client.me()
    sessionStorage.setItem(tokenKey, s.accessToken)
    localStorage.setItem(loginHint, '1')
    setSession(s.accessToken)
    refreshUser(person)
    load(false)
    const destination = safeReturnTo(new URLSearchParams(location.search).get('returnTo'))
    const home = person.role === 'agent' ? '/partner' : person.role === 'admin' ? '/admin' : '/'
    go(
      !person.onboarded
        ? '/onboarding?returnTo=' + encodeURIComponent(destination)
        : destination === '/' || destination.startsWith('/login')
          ? home
          : destination,
      true,
    )
  }
  function requireTenant() {
    if (!user) {
      login()
      return false
    }
    if (user.role !== 'student') {
      toast(t('forbidden'))
      return false
    }
    return true
  }
  async function toggleFavorite(p: Property) {
    if (!requireTenant() || pending.current.has(p.id)) return false
    pending.current.add(p.id)
    try {
      const { isFavorite } = await api.favorite(p.id, !favoriteIds.has(p.id))
      favorites((prev) => {
        const next = new Set(prev)
        if (isFavorite) next.add(p.id)
        else next.delete(p.id)
        return next
      })
      if (page === 'me') update()
      return isFavorite
    } catch (e) {
      toast(errorMessage(e, lang))
    } finally {
      pending.current.delete(p.id)
    }
    return false
  }
  const ctx: Shell = {
    api,
    user,
    t,
    lang,
    changeLang,
    features,
    login,
    logged,
    logout,
    clear,
    refreshUser,
    toast,
    update,
    revision,
    favoriteIds,
    toggleFavorite,
    notice,
    requireTenant,
  }
  return (
    <Context.Provider value={ctx}>
      {page === 'map' ? (
        <MapOnly id={sub} />
      ) : page === 'city' || (!page && location.hash.length > 1) || unit !== undefined ? (
        <Suspense fallback={<Loading />}>
          {unit !== undefined ? <Unit key={unit} id={unit} /> : <CityEntry />}
        </Suspense>
      ) : (
        <>
          <Header page={page} atlas={atlas} />
          <main
            className={
              atlas
                ? 'at-main'
                : page === 'explore'
                  ? 'iv-mapmain'
                  : page === 'messages' && sub
                    ? 'iv-chatmain'
                    : 'wrap iv-main'
            }
          >
            {loading ? (
              <Loading />
            ) : (
              <Suspense fallback={<Loading />}>
                <Page path={path} query={query} />
              </Suspense>
            )}
          </main>
          {!atlas && page !== 'explore' && !(page === 'messages' && sub) && (
            <footer className="wrap">
              <span>住晴 Iesora</span>
              <div className="flex">
                <a href="/agents">{t('agents')}</a>
                <a href="/terms">{t('terms')}</a>
                <a href="/privacy">{t('privacy')}</a>
                <a href="/rental-statement">{t('rentalStatement')}</a>
              </div>
            </footer>
          )}
          {notice && (
            <output className="toast" aria-live="polite">
              {notice}
            </output>
          )}
        </>
      )}
    </Context.Provider>
  )
}
