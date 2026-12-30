import { useMemo, useState } from 'react'
import { Image, Platform, StyleSheet, Text, View } from 'react-native'
import { SvgXml } from 'react-native-svg'
import { atlasArt, type Property } from '@iesora/shared'
import { useApp } from './base'
import { atlasLabels } from './NativeAtlasTexts'

export function NativeAtlasPhoto({ p, large = false }: { p: Property; large?: boolean }) {
  const { api, lang, t } = useApp()
  const photo = p.photos[0]
  const [failed, setFailed] = useState<string>()
  const url = photo ? api.asset((!large && photo.thumbnailUrl) || photo.url) : ''
  const actual = url && url !== failed
  const art = useMemo(
    () => (actual ? undefined : atlasArt({ art: p.art, layout: p.layout })),
    [actual, p.art, p.layout],
  )
  if (!art)
    return (
      <Image
        style={styles.fill}
        resizeMode="cover"
        source={{ uri: url }}
        onError={() => setFailed(url)}
        accessibilityLabel={photo?.kind === 'floorplan' ? t('floorplan') : t('photos')}
      />
    )
  return (
    <View style={styles.fill}>
      {Platform.OS === 'web' ? (
        <Image
          style={styles.fill}
          resizeMode={art.kind === 'plan' ? 'contain' : 'cover'}
          source={{ uri: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(art.svg) }}
        />
      ) : (
        <SvgXml
          xml={art.svg}
          width="100%"
          height="100%"
          preserveAspectRatio={art.kind === 'plan' ? 'xMidYMid meet' : 'xMidYMid slice'}
        />
      )}
      <Text style={styles.badge}>{atlasLabels(lang)[art.kind]}</Text>
    </View>
  )
}
const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%', backgroundColor: '#f0eee8' },
  badge: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    color: 'white',
    backgroundColor: '#183632b0',
    fontSize: 9.5,
    lineHeight: 15,
    borderRadius: 4,
    overflow: 'hidden',
    paddingHorizontal: 5,
  },
})
