import { useState } from 'react'
import { Linking, Modal } from 'react-native'
import { View, Text, SafeAreaView, useDark } from './native'
import { commute, localized, tripText, type Property, type School } from '@iesora/shared'
import { Button, useApp, useLoad, ui } from './base'
import { tripTo } from './looks/Sun'
import { AtlasBridge } from './AtlasBridge'
import { atlasLabels } from './NativeAtlasTexts'

export function MapView({ p, schoolId }: { p: Property; schoolId?: string }) {
  const { t, lang } = useApp()
  const a = atlasLabels(lang)
  const query = useLoad('atlas/detail/' + schoolId, (api) =>
    schoolId ? api.get<School>('/schools/' + encodeURIComponent(schoolId)) : Promise.resolve(null),
  )
  const school = query.data || p.firstSchool || undefined
  const target = school ? { ...p, commute: commute(p, school) } : p
  const trip = tripTo(p, school)
  const [expanded, set] = useState(false)
  const openStreet = () =>
    void Linking.openURL(
      'https://www.openstreetmap.org/?mlat=' + p.lat + '&mlon=' + p.lng + '#map=16/' + p.lat + '/' + p.lng,
    )
  const map = (
    <AtlasBridge
      properties={[target]}
      school={school}
      selected={p.id}
      budget={{}}
      mode="monthly"
      detail
      dark={useDark()}
      expanded={expanded}
      onSelect={() => {}}
      onMode={() => {}}
      onArea={() => {}}
      onExpand={() => set(!expanded)}
      onList={openStreet}
    />
  )
  return (
    <>
      {school && target.commute && (
        <Text style={ui.note}>
          {localized(school, lang)} ·{' '}
          {trip?.rail ? tripText(trip, lang) : a.campusWalk(target.commute.walkMin) + ' · ' + a.estimate}
        </Text>
      )}
      <View style={{ height: 294, borderRadius: 14, overflow: 'hidden' }}>{!expanded && map}</View>
      {expanded && (
        <Modal visible onRequestClose={() => set(false)}>
          <SafeAreaView style={{ flex: 1 }}>{map}</SafeAreaView>
        </Modal>
      )}
      <Button mode="link" label={t('viewMap')} action={openStreet} icon="map-outline" />
    </>
  )
}
