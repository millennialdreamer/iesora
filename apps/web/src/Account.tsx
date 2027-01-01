import { Alerts } from './atlas/Plans'
import { JourneyLine, Prepare, Roommates } from './Prepare'
import { SavedHomes } from './Shared'
import { useState } from 'react'
import {
  channels,
  languages,
  localized,
  safeReturnTo,
  type Lang,
  type PrivateAgent,
  type Report,
  type School,
} from '@iesora/shared'
import { go, useAction, useData, useShell, Loading } from './state'
import { ConfirmAction, FileField, RecordsList, Status, textOf } from './Controls'
import { Homes } from './Home'
import { Applications, Inquiries, Viewings } from './Records'
const tabs = [
  ['', 'overview'],
  ['inquiries', 'inquiries'],
  ['viewings', 'viewings'],
  ['favorites', 'favorites'],
  ['searches', 'searches'],
  ['leases', 'leases'],
  ['prepare', 'prepare'],
  ['roommates', 'roommates'],
  ['reports', 'reports'],
] as const
export function Account({ tab }: { tab: string }) {
  const { user, t, api, logout } = useShell()
  const favorites = useData('favorite-list', (a) => a.favorites())
  if (!user) return null
  const student = user.role === 'student'
  return (
    <div className="flow">
      {student && tab ? (
        <div className="pagehead">
          <a href="/me" className="iv-more">
            ‹ {t('me')}
          </a>
          <h1>{t(tabs.find(([path]) => path === tab)?.[1] ?? 'favorites')}</h1>
        </div>
      ) : (
        <>
          <div className="pagehead">
            <h1>{t('me')}</h1>
            <button className="link" onClick={logout}>
              {t('logout')}
            </button>
          </div>
          <div
            className="tabs"
            ref={(e) => {
              const on = e?.querySelector<HTMLElement>('.selected')
              if (e && on) e.scrollLeft = on.offsetLeft - e.clientWidth / 2 + on.clientWidth / 2
            }}
          >
            {tabs
              .filter(([path]) => student || ['', 'reports'].includes(path))
              .map(([path, k]) => (
                <a
                  key={k}
                  aria-current={path === tab ? 'page' : undefined}
                  className={'chip' + (tab === path ? ' selected' : '')}
                  href={'/me' + (path ? '/' + path : '')}
                >
                  {t(k)}
                </a>
              ))}
          </div>
        </>
      )}
      {!tab ? (
        <div className="narrow flow">
          <section className="box flow">
            <div className="head">
              <div className="flex">
                {user.avatarUrl && <img className="avatar" src={api.asset(user.avatarUrl)} alt="" />}
                <h2>{user.nickname}</h2>
              </div>
              <a className="soft" href="/me/edit">
                {t('edit')}
              </a>
            </div>
            <p>{user.email || user.phone}</p>
            <div className="actions">
              <a className="btn" href="/notifications">
                {t('notifications')}
              </a>
              <a className="soft" href="/settings">
                {t('settings')}
              </a>
              {student ? (
                <a className="link" href="/agent/apply">
                  {t('agentApply')}
                </a>
              ) : (
                <a className="btn" href={user.role === 'admin' ? '/admin' : '/partner'}>
                  {t('openWorkspace')}
                </a>
              )}
            </div>
          </section>
          {student && (
            <>
              <JourneyLine />
              <h2>{t('favorites')}</h2>
              {favorites.data?.length ? (
                <Homes items={favorites.data.slice(0, 2)} />
              ) : (
                <a className="link" href="/rent">
                  {t('browse')} →
                </a>
              )}
            </>
          )}
        </div>
      ) : tab === 'favorites' || tab === 'shortlist' ? (
        favorites.data?.length ? (
          <SavedHomes homes={favorites.data} />
        ) : (
          <a href="/rent">{t('browse')}</a>
        )
      ) : (
        <div className="narrow flow">
          {tab === 'inquiries' ? (
            <Inquiries />
          ) : tab === 'searches' ? (
            <Alerts />
          ) : tab === 'prepare' ? (
            <Prepare />
          ) : tab === 'roommates' ? (
            <Roommates />
          ) : tab === 'viewings' ? (
            <Viewings />
          ) : tab === 'leases' ? (
            <Applications />
          ) : tab === 'reports' ? (
            <RecordsList<Report> path="/me/reports">
              {(r) => (
                <>
                  <div className="head">
                    <h3>{r.note || r.reason}</h3>
                    <Status value={r.status} />
                  </div>
                  <p>{r.result}</p>
                </>
              )}
            </RecordsList>
          ) : (
            t('missing')
          )}
        </div>
      )}
    </div>
  )
}
export function Profile({ first }: { first: boolean }) {
  const { api, user, t, lang, refreshUser, toast } = useShell()
  const schools = useData('schools', (a) => a.all<School>('/schools'))
  const { pending, run } = useAction()
  const [avatar, setAvatar] = useState<string>()
  if (!user) return null
  return (
    <div className="narrow flow">
      <h1>{t(first ? 'onboarding' : 'edit')}</h1>
      <form
        className="box flow"
        onSubmit={(e) => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget)
          void run(async () => {
            const basics = {
              nickname: textOf(fd, 'nickname'),
              locale: textOf(fd, 'locale'),
              nationality: textOf(fd, 'nationality').toUpperCase() || null,
            }
            const contacts = channels
              .map((method) => ({ method, value: textOf(fd, method) }))
              .filter((x) => x.value)
            const u = await api.saveProfile(
              first
                ? basics
                : {
                    ...basics,
                    schoolId: textOf(fd, 'schoolId') || null,
                    birthDate: textOf(fd, 'birthDate') || null,
                    contacts,
                    avatarKey: avatar,
                  },
            )
            refreshUser(u)
            go(first ? safeReturnTo(new URLSearchParams(location.search).get('returnTo')) : '/me', true)
            toast(t('updated'))
          })
        }}
      >
        <label>
          {t('nickname')}
          <input name="nickname" required maxLength={40} defaultValue={first ? '' : user.nickname} />
        </label>
        <label>
          {t('lang')}
          <select name="locale" defaultValue={lang}>
            {Object.entries(languages).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('nationality')} · {t('optional')}
          <input
            name="nationality"
            pattern="[A-Za-z]{2}"
            maxLength={2}
            placeholder="ISO · CN / JP / …"
            defaultValue={user.nationality ?? ''}
          />
        </label>
        {!first && (
          <>
            <FileField label={t('avatar')} purpose="avatar" onReady={setAvatar} />
            <label>
              {t('birthdate')}
              <input type="date" name="birthDate" defaultValue={user.birthDate ?? ''} />
              <small>{t('ageNote')}</small>
            </label>
            <label>
              {t('school')}
              <select name="schoolId" defaultValue={user.schoolId ?? ''} key={schools.data?.length}>
                <option value="">{t('optional')}</option>
                {schools.data?.map((s) => (
                  <option value={s.id} key={s.id}>
                    {localized(s, lang)}
                  </option>
                ))}
              </select>
            </label>
            <div className="editorgrid">
              {channels.map((c) => (
                <label key={c}>
                  {t(c)}
                  <input name={c} defaultValue={user.contacts?.find((x) => x.method === c)?.value || ''} />
                </label>
              ))}
            </div>
          </>
        )}
        <button className="btn" disabled={pending}>
          {t('save')}
        </button>
      </form>
    </div>
  )
}
export function AgentForm() {
  const { t, api, refreshUser, update } = useShell(),
    { run, pending } = useAction()
  const state = useData('my-agent', (a) => a.get<PrivateAgent>('/me/agent'))
  const [file, setFile] = useState('')
  if (!state.data) return <Loading {...state} />
  const agent = state.data
  return (
    <div className="narrow flow">
      <h1>{t('agentApply')}</h1>
      <Status value={agent.verifyStatus} />
      {agent.rejectReason && <p className="note">{agent.rejectReason}</p>}
      {['none', 'rejected'].includes(agent.verifyStatus) && (
        <form
          className="box flow"
          onSubmit={(e) => {
            e.preventDefault()
            const fd = new FormData(e.currentTarget)
            void run(async () => {
              await api.post('/agents/apply', {
                ...Object.fromEntries(fd),
                consent: true,
                licenseFileKey: file,
              })
              refreshUser(await api.me())
              update()
            })
          }}
        >
          {(['company', 'licenseNo', 'representative', 'phone'] as const).map((k) => (
            <label key={k}>
              {t(k)}
              <input required name={k} defaultValue={agent[k]} />
            </label>
          ))}
          <FileField
            purpose="license"
            label={t('licenseFile')}
            onReady={setFile}
            accept="image/jpeg,image/png,image/webp,application/pdf"
          />
          <label className="check">
            <input type="checkbox" required />
            {t('agentConsent')}
          </label>
          <button className="btn" disabled={pending || !file}>
            {t('submit')}
          </button>
        </form>
      )}
    </div>
  )
}
export function Settings() {
  const { api, t, lang, changeLang, clear } = useShell()
  const res = useData('preferences', (a) => a.get<{ notify: boolean; privacy: boolean }>('/me/preferences'))
  async function leave(all: boolean) {
    if (all) await api.post('/auth/logout-all')
    else await api.send('/me', 'DELETE')
    clear()
    go('/', true)
  }
  if (!res.data) return <Loading {...res} />
  return (
    <div className="narrow flow">
      <h1>{t('settings')}</h1>
      <div className="box flow">
        <label>
          {t('lang')}
          <select value={lang} onChange={(e) => changeLang(e.target.value as Lang)}>
            {Object.entries(languages).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {(['notify', 'privacy'] as const).map((k) => (
          <label className="check" key={k}>
            <input
              type="checkbox"
              checked={res.data![k]}
              onChange={(e) =>
                void api.patch('/me/preferences', { [k]: e.target.checked }).then(res.reload)
              }
            />
            {t(k === 'notify' ? 'notifyPref' : 'privacyPref')}
          </label>
        ))}
        <a className="link" href="/privacy">
          {t('privacy')}
        </a>
        <ConfirmAction title={t('logoutAll')} work={() => leave(true)} />
        <ConfirmAction tone="link danger" title={t('deleteAccount')} work={() => leave(false)}>
          <p>{t('deleteWarning')}</p>
        </ConfirmAction>
      </div>
    </div>
  )
}
