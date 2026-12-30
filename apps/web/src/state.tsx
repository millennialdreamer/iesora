import { appPath, sitePath } from './sitePaths'
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { X, LoaderCircle } from 'lucide-react'
import {
  ApiError,
  createApi,
  translator,
  errorMessage,
  type Lang,
  type User,
  type Features,
  type Client,
  type Session,
  type Translator,
  type Property,
} from '@iesora/shared'

export const apiBase = import.meta.env.VITE_API_URL || '/api/v1'
export const publicApi = /* @__PURE__ */ createApi(apiBase)
export type Shell = {
  notice: string
  api: Client
  user: User | null
  lang: Lang
  t: Translator
  changeLang: (lang: Lang) => void
  features: Features
  login: () => void
  logged: (session: Session) => Promise<void>
  clear: () => void
  logout: () => void
  refreshUser: (user: User) => void
  toast: (message: string) => void
  update: () => void
  revision: number
  favoriteIds: Set<string>
  toggleFavorite: (p: Property) => Promise<void>
  requireTenant: (adult?: boolean) => boolean
}
// Fast Refresh can update a consumer before its provider when the shared package rebuilds.
// Keep a single context identity until the tab actually reloads.
export const Context: ReturnType<typeof createContext<Shell | null>> =
  import.meta.hot?.data?.shellContext ?? createContext<Shell | null>(null)
if (import.meta.hot?.data) import.meta.hot.data.shellContext = Context
export function useShell() {
  const ctx = useContext(Context)
  if (!ctx) throw Error('Missing shell')
  return ctx
}
const listen = (cb: () => void) => {
  window.addEventListener('popstate', cb)
  return () => window.removeEventListener('popstate', cb)
}
export const usePath = () =>
  useSyncExternalStore(listen, () => appPath(location.pathname) + location.search)
export const go = (path: string, replace = false) => {
  if (!path.startsWith('/') || path.startsWith('//')) return
  history[replace ? 'replaceState' : 'pushState']({}, '', sitePath(path))
  window.dispatchEvent(new PopStateEvent('popstate'))
}
export function useData<T>(key: string, get: (api: Client) => Promise<T>) {
  const { api, revision, lang } = useShell()
  const [nonce, retry] = useState(0)
  const fetcher = useRef(get)
  useEffect(() => {
    fetcher.current = get
  }, [get])
  const [result, set] = useState<{ key: string; api: Client; data?: T; error?: unknown }>()
  useEffect(() => {
    let current = true
    fetcher.current(api).then(
      (data) => {
        if (current) set({ key, api, data })
      },
      (error) => {
        if (current) set({ key, api, error })
      },
    )
    return () => {
      current = false
    }
  }, [key, api, revision, nonce])
  const active = result?.key === key && result.api === api ? result : undefined
  return {
    data: active?.data,
    error: active?.error ? errorMessage(active.error, lang) : '',
    reload: () => retry((n) => n + 1),
  }
}
export function useAction() {
  const { toast, lang, update } = useShell()
  const [pending, set] = useState(false)
  const ref = useRef(false)
  const run = useCallback(
    async (task: () => Promise<void>) => {
      if (ref.current) return
      ref.current = true
      set(true)
      try {
        await task()
      } catch (e) {
        if (e instanceof ApiError && e.code === 'inquiryUpdated') update()
        toast(errorMessage(e, lang))
      } finally {
        ref.current = false
        set(false)
      }
    },
    [toast, lang, update],
  )
  return { pending, run }
}
export function Loading({ error, reload }: { error?: string; reload?: () => void }) {
  const { t } = useShell()
  return (
    <div className="empty" role="status">
      {error ? (
        <>
          <p>{error}</p>
          <button className="soft" onClick={reload}>
            {t('retry')}
          </button>
        </>
      ) : (
        <>
          <LoaderCircle className="spin" size={22} />
          {t('loading')}
        </>
      )}
    </div>
  )
}
export function Empty({ children }: { children?: ReactNode }) {
  const { t } = useShell()
  return <div className="empty">{children || t('none')}</div>
}
export function Dialog({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const { t, notice } = useShell()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (d.showModal) d.showModal()
    else d.setAttribute('open', '')
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      d.close?.()
      document.body.style.overflow = overflow
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="dialog-title">
        <h2>{title}</h2>
        <button type="button" className="icon" aria-label={t('close')} onClick={close}>
          <X size={20} />
        </button>
      </div>
      {children}
      {notice && <output className="dialog-notice">{notice}</output>}
    </dialog>
  )
}
export function Section({
  title,
  children,
  action,
}: {
  title: string
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <section className="section">
      <div className="head">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}
export { translator }
