import { useState } from 'react'
import { Linking } from 'react-native'
import { Text, View } from './native'
import { localTime, pick, statusLabel, type Viewing } from '@iesora/shared'
import { useApp, Button, Field, ui } from './base'
import { Command, Submit, useTimes, timeRange } from './Common'
import { copyOut } from './HomeLife'

export function ViewingRow({ v, partner }: { v: Viewing; partner: boolean }) {
  const { t, api, lang } = useApp()
  const times = useTimes()
  const [place, set] = useState('')
  const [link, setLink] = useState('')
  const path = '/partner/viewings/' + v.id
  const choices = v.confirmedSlot ? [v.confirmedSlot] : v.candidateSlots
  return (
    <>
      <Text style={ui.h3}>
        {v.property.title} · {statusLabel(v.status, lang)}
      </Text>
      <Text style={ui.text}>
        {partner ? v.student.nickname : v.agent.company} · {t(v.mode)} · {t(v.contactMethod)}{' '}
        {v.contactValue}
      </Text>
      {v.meetingPlace && (
        <Text selectable style={ui.note}>
          {v.meetingPlace}
        </Text>
      )}
      {!partner && v.status === 'confirmed' && v.mode === 'online' && !!v.meetingPlace && (
        <Button
          mode="soft"
          icon="people-outline"
          label={pick(lang)('叫家人一起看', '家族も一緒に見る', 'Invite family')}
          action={() =>
            void copyOut(
              v.property.title +
                '\n' +
                (v.confirmedSlot ? timeRange(v.confirmedSlot) + '\n' : '') +
                v.meetingPlace,
            )
          }
        />
      )}
      {!!v.recordingUrl && (
        <Button
          mode="soft"
          icon="play-circle-outline"
          label={pick(lang)('看录像', '録画を見る', 'Watch the recording')}
          action={() => void Linking.openURL(v.recordingUrl!)}
        />
      )}
      {partner && ['confirmed', 'completed'].includes(v.status) && (
        <Command
          label={pick(lang)('留下录像', '録画を共有', 'Add recording')}
          work={() => api.post(path + '/recording', { url: link.trim() })}
        >
          <Field
            label={pick(lang)('录像链接（https 开头）', '録画のリンク（https）', 'Recording link (https)')}
            value={link}
            onChangeText={setLink}
          />
        </Command>
      )}
      {choices.map((s, i) => (
        <View style={ui.stack} key={i}>
          <Text style={ui.label}>{timeRange(s)}</Text>
          {!partner && !!localTime(s.startAt, lang) && (
            <Text style={ui.muted}>{localTime(s.startAt, lang)}</Text>
          )}
          {partner && v.status === 'requested' && (
            <Command
              label={t('confirm')}
              work={() => api.post(path + '/confirm', { slotIndex: i, meetingPlace: place || undefined })}
            >
              <Text style={ui.note}>{timeRange(s)}</Text>
              <Field label={t('meeting')} value={place} onChangeText={set} />
            </Command>
          )}
          {!partner && v.status === 'rescheduling' && (
            <Submit
              label={t('accept')}
              work={() => api.post('/me/viewings/' + v.id + '/accept', { slotIndex: i })}
            />
          )}
        </View>
      ))}
      {!partner && ['confirmed', 'rescheduling'].includes(v.status) && (
        <Command
          label={pick(lang)('申请改期', '日程を変更', 'Reschedule')}
          work={() => api.post('/me/viewings/' + v.id + '/reschedule', { slots: times.get() })}
        >
          {times.rows}
        </Command>
      )}
      {partner && ['requested', 'confirmed'].includes(v.status) && (
        <Command label={t('propose')} work={() => api.post(path + '/propose', { slots: times.get() })}>
          {times.rows}
        </Command>
      )}
      {partner && v.status === 'confirmed' && (
        <View style={ui.row}>
          <Command label={t('complete')} path={path + '/complete'} />
          <Command label={t('noShow')} path={path + '/no-show'} />
        </View>
      )}
      {['requested', 'confirmed', 'rescheduling'].includes(v.status) && (
        <Command input="reason" label={t('cancel')} path={'/viewings/' + v.id + '/cancel'} />
      )}
    </>
  )
}
