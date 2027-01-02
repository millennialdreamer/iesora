import { EmptyArt } from './looks/parts'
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
  type RefObject,
  type TouchEvent,
} from 'react'
import { X } from 'lucide-react'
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
  toggleFavorite: (p: Property) => Promise<void | boolean>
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
/** Opens a home from its card. Where the browser can, the photo grows into the detail page. */
export function visit(link: Element, path: string) {
  const photo = link.closest('[data-card], .homecard')?.querySelector<HTMLElement>('.gal, .room')
  const start = (document as { startViewTransition?: (f: () => void) => unknown }).startViewTransition
  if (!photo || !start || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return go(path)
  photo.style.setProperty('view-transition-name', 'home-photo')
  start.call(document, () => {
    photo.style.removeProperty('view-transition-name')
    go(path)
  })
}
// Homes already seen in a list open at once; the full record replaces them when it arrives.
const known = new Map<string, Property>()
export const remember = (list: readonly Property[]) => {
  for (const p of list) known.set(p.id, p)
}
export const recall = (id: string) => known.get(id)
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
        <span className="lk-ghosts" aria-label={t('loading')}>
          {[0, 1, 2].map((i) => (
            <span key={i}>
              <i />
              <i />
              <i />
            </span>
          ))}
        </span>
      )}
    </div>
  )
}
export function Empty({ children }: { children?: ReactNode }) {
  const { t } = useShell()
  return (
    <div className="empty">
      <EmptyArt>{children || t('none')}</EmptyArt>
    </div>
  )
}
/** On a phone, drag the title bar down to put the sheet away. */
function usePullDown(ref: RefObject<HTMLDialogElement | null>, close: () => void) {
  const from = useRef<number>(undefined)
  const shift = (y: number) => ref.current?.style.setProperty('translate', y ? '0 ' + y + 'px' : '')
  return {
    onTouchStart: (e: TouchEvent) => {
      from.current = innerWidth < 700 && e.touches.length === 1 ? e.touches[0]!.clientY : undefined
    },
    onTouchMove: (e: TouchEvent) => {
      if (from.current !== undefined) shift(Math.max(0, e.touches[0]!.clientY - from.current))
    },
    onTouchEnd: (e: TouchEvent) => {
      const far = from.current !== undefined && e.changedTouches[0]!.clientY - from.current > 90
      from.current = undefined
      shift(0)
      if (far) close()
    },
    onTouchCancel: () => shift(0),
  }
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
  const pull = usePullDown(ref, close)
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
      <div className="dialog-title" {...pull}>
        <i className="grip" aria-hidden="true" />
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
