import { useState } from 'react'
import { Text, View } from './native'
import {
  ApiError,
  pick,
  channels,
  languages,
  localized,
  type User,
  type Lang,
  type Session,
  type School,
} from '@iesora/shared'
import { Button, Sheet, Field, Chip, ui, useApp, useLoad, useWork } from './base'
import { SelectFile } from './Common'
import { internal } from './session'
export function Login({ close }: { close: () => void }) {
  const { t, api, lang, logged } = useApp(),
    { busy, run } = useWork()
  const [who, id] = useState(''),
    [sent, to] = useState(''),
    [code, write] = useState(''),
    [otp, pin] = useState(''),
    [mfa, requireMfa] = useState(false)
  if (internal) {
    const l = pick(lang)
    const title = l('选择内测身份', 'テスト用アカウント', 'Choose test profile')
    return (
      <Sheet title={title} close={close}>
        <Text style={ui.muted}>
          {l(
            '这些是共享测试账号。操作会保存在已配对的电脑上，请勿发送真实材料。',
            '共有テスト用です。個人情報を入力しないでください。',
            'Shared test accounts. Data is saved on the paired Mac. Use fictional details only.',
          )}
        </Text>
        {['student', 'agent1', 'agent2', 'agent3'].map((role, i) => (
          <Button
            key={role}
            label={i === 0 ? t('tenant') : t('agent') + ' ' + i}
            mode={i === 0 ? 'solid' : 'soft'}
            disabled={busy}
            action={() =>
              run(async () => {
                const session = await api.post<Session>('/lab/session', { role, locale: lang })
                await logged(session)
              })
            }
          />
        ))}
      </Sheet>
    )
  }
  const request = (recipient: string) =>
    run(async () => {
      const res = await api.requestCode(recipient)
      id(recipient)
      to(recipient)
      write(__DEV__ ? ((res as { previewCode?: string }).previewCode ?? '') : '')
      pin('')
      requireMfa(false)
    })
  const verify = () =>
    run(async () => {
      try {
        await logged(await api.login(who, code, lang, otp))
      } catch (e) {
        if (e instanceof ApiError && e.code.startsWith('mfa')) requireMfa(true)
        throw e
      }
    })
  return (
    <Sheet title={t('login')} close={close}>
      <Text style={ui.muted}>{t('auto')}</Text>
      <Field label={t('identifier')} autoComplete="username" value={who} onChangeText={id} />
      {sent && sent === who ? (
        <>
          <Field
            label={t('code')}
            value={code}
            onChangeText={write}
            keyboardType="number-pad"
            maxLength={6}
          />
          {(mfa || (__DEV__ && who === 'admin@example.test')) && (
            <Field
              label={t('mfa')}
              value={otp}
              onChangeText={pin}
              keyboardType="number-pad"
              maxLength={6}
            />
          )}
          <Button label={t('signIn')} action={verify} disabled={busy || code.length !== 6} />
          <Button mode="link" label={t('reopen')} action={() => request(who)} disabled={busy} />
        </>
      ) : (
        <Button label={t('getCode')} disabled={busy || !who.trim()} action={() => request(who)} />
      )}
      {__DEV__ && (
        <>
          <Button
            label={t('google')}
            mode="soft"
            action={() => run(async () => logged(await api.google('local-browser', lang)))}
          />
          <Text style={ui.muted}>
            {pick(lang)(
              '本地取码 · 不会发送短信或邮件',
              'ローカルテスト用です。SMSやメールは送信されません。',
              'Local sign-in only. No text or email will be sent.',
            )}
          </Text>
          <View style={ui.row}>
            {['student', 'agent1', 'agent2', 'agent3', 'admin'].map((n, i) => (
              <Chip
                key={n}
                disabled={busy}
                label={i === 0 ? t('tenant') : i === 4 ? t('admin') : t('agent') + ' ' + i}
                action={() => request(n + '@example.test')}
              />
            ))}
          </View>
        </>
      )}
    </Sheet>
  )
}
export function Profile({ person, first = false }: { person: User; first?: boolean }) {
  const { t, api, lang, profile, toast } = useApp(),
    { busy, run } = useWork()
  const [nickname, name] = useState(first ? '' : person.nickname),
    [locale, choose] = useState<Lang>(lang)
  const [nationality, nation] = useState(person.nationality ?? ''),
    [birthDate, date] = useState(person.birthDate ?? '')
  const [avatarKey, select] = useState(person.avatarKey),
    [schoolId, school] = useState(person.schoolId)
  const [values, set] = useState<Record<string, string>>(
    Object.fromEntries((person.contacts ?? []).map((c) => [c.method, c.value])),
  )
  const schools = useLoad('schools', (a) => a.all<School>('/schools'))
  return (
    <View style={ui.stack}>
      <Field label={t('nickname')} value={nickname} onChangeText={name} />
      <View style={ui.row}>
        {(Object.keys(languages) as Lang[]).map((k) => (
          <Chip key={k} label={languages[k]} selected={k === locale} action={() => choose(k)} />
        ))}
      </View>
      <Field
        label={t('nationality') + ' · ' + t('optional')}
        placeholder="ISO"
        maxLength={2}
        value={nationality}
        onChangeText={nation}
      />
      {!first && (
        <>
          <Field label={t('birthdate')} placeholder="YYYY-MM-DD" value={birthDate} onChangeText={date} />
          <SelectFile
            images
            label={t('avatar') + (avatarKey ? ' ✓' : '')}
            purpose="avatar"
            onReady={select}
          />
          <Text style={ui.label}>{t('school')}</Text>
          <View style={ui.row}>
            {schools.data?.map((s) => (
              <Chip
                label={localized(s, lang)}
                key={s.id}
                selected={schoolId === s.id}
                action={() => school(s.id === schoolId ? null : s.id)}
              />
            ))}
          </View>
          {channels.map((c) => (
            <Field
              label={t(c)}
              key={c}
              value={values[c] || ''}
              onChangeText={(value) => set({ ...values, [c]: value })}
            />
          ))}
        </>
      )}
      <Button
        label={t('save')}
        disabled={busy || !nickname.trim()}
        action={() =>
          run(async () => {
            await api.saveProfile({
              nickname,
              nationality: nationality.trim().toUpperCase() || null,
              locale,
              ...(first
                ? {}
                : {
                    birthDate: birthDate || null,
                    schoolId,
                    avatarKey,
                    contacts: channels
                      .filter((k) => values[k])
                      .map((method) => ({ method, value: values[method] })),
                  }),
            })
            profile(await api.me())
            toast(t('updated'))
          })
        }
      />
    </View>
  )
}
