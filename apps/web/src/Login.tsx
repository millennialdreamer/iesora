import { useState } from 'react'
import { ArrowLeft, MailCheck } from 'lucide-react'
import { ApiError, pick, safeReturnTo } from '@iesora/shared'
import { useAction, useShell, go } from './state'

export function Login() {
  const { t, api, lang, toast, logged } = useShell()
  const [id, setId] = useState(''),
    [code, setCode] = useState(''),
    [otp, setOtp] = useState('')
  const [sent, sentTo] = useState(''),
    [mfa, setMfa] = useState(false)
  const { run, pending } = useAction()
  const destination = safeReturnTo(new URLSearchParams(location.search).get('returnTo'))
  function request(value: string) {
    void run(async () => {
      const response = await api.requestCode(value)
      setId(value)
      sentTo(value)
      setCode(import.meta.env.DEV ? ((response as { previewCode?: string }).previewCode ?? '') : '')
      setOtp('')
      setMfa(false)
    })
  }
  async function verify() {
    try {
      await logged(await api.login(id, code, lang, otp))
    } catch (e) {
      if (e instanceof ApiError && e.code.startsWith('mfa')) setMfa(true)
      throw e
    }
  }
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
  function google() {
    if (import.meta.env.DEV && !clientId) {
      void run(async () => logged(await api.google('local-browser', lang)))
      return
    }
    if (!clientId) return toast(t('unavailable'))
    const start = () => {
      const g = (
        window as unknown as {
          google: {
            accounts: {
              id: {
                initialize: (o: {
                  client_id: string
                  callback: (response: { credential: string }) => void
                }) => void
                prompt: () => void
              }
            }
          }
        }
      ).google
      g.accounts.id.initialize({
        client_id: clientId,
        callback: ({ credential }) => void run(async () => logged(await api.google(credential, lang, otp))),
      })
      g.accounts.id.prompt()
    }
    if ('google' in window) {
      start()
      return
    }
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.onload = start
    script.onerror = () => toast(t('unavailable'))
    document.head.append(script)
  }
  return (
    <div className="auth-page flow">
      <button className="link fit" onClick={() => go(destination, true)}>
        <ArrowLeft size={16} />
        {t('back')}
      </button>
      <form
        className="box flow"
        onSubmit={(e) => {
          e.preventDefault()
          if (sent !== id) request(id)
          else void run(verify)
        }}
      >
        <MailCheck size={31} color="var(--orange)" />
        <h1>{t('login')}</h1>
        <p className="muted small">{t('auto')}</p>
        <label>
          {t('identifier')}
          <input
            value={id}
            autoComplete="username"
            onChange={(e) => setId(e.target.value)}
            required
            placeholder="name@school.jp / +86 …"
          />
        </label>
        {sent && sent === id ? (
          <>
            <label>
              {t('code')}
              <input
                inputMode="numeric"
                pattern="[0-9]{6}"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                autoComplete="one-time-code"
              />
            </label>
            {(mfa || (import.meta.env.DEV && id === 'admin@example.test')) && (
              <label>
                {t('mfa')}
                <input
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                />
                {import.meta.env.DEV && <small>npm run admin:otp</small>}
              </label>
            )}
            <button className="btn" disabled={pending}>
              {t('signIn')}
            </button>
            <button type="button" className="link fit" disabled={pending} onClick={() => request(id)}>
              {t('reopen')}
            </button>
          </>
        ) : (
          <button className="btn" disabled={pending}>
            {t('getCode')}
          </button>
        )}
        {(clientId || import.meta.env.DEV) && (
          <button type="button" className="outline" onClick={google}>
            {t('google')}
          </button>
        )}
        {import.meta.env.DEV && (
          <div className="note flow">
            <small>
              {pick(lang)(
                '开发环境 · 本地取码，不会发送邮件或短信',
                '開発環境です。SMSやメールは送信されません。',
                'Development only. No text or email will be sent.',
              )}
            </small>
            <div className="chips">
              {['student', 'agent1', 'agent2', 'agent3', 'admin'].map((name, i) => (
                <button
                  type="button"
                  className="chip"
                  key={name}
                  disabled={pending}
                  onClick={() => request(name + '@example.test')}
                >
                  {i === 0 ? t('tenant') : i === 4 ? t('admin') : t('agent') + ' ' + i}
                </button>
              ))}
            </div>
          </div>
        )}
      </form>
    </div>
  )
}
