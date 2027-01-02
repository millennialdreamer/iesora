import { useMemo, useState, useRef, useLayoutEffect } from 'react'
import { Image, Platform, StyleSheet, Text as RawText, type ScrollView as Scroller } from 'react-native'
import { Pressable, ScrollView, Text, View, useDark } from './native'
import { SvgXml } from 'react-native-svg'
import { homeGallery, pick, samplePhotos, stagedSample, type Property } from '@iesora/shared'
import { useApp } from './base'
import { stockImage } from './stockImage'
import { atlasLabels } from './NativeAtlasTexts'

type Slide = { url?: string; svg?: string; label: string; plan: boolean; room?: boolean; staged?: string }
export function useSlides(p: Property, large = false): Slide[] {
  const { api, lang } = useApp()
  return useMemo(() => {
    const l = pick(lang),
      names = atlasLabels(lang)
    if (p.photos.length)
      return p.photos.map((x) => ({
        url: api.asset((!large && x.thumbnailUrl) || x.url),
        label: x.kind === 'floorplan' ? l('户型图', '間取り図', 'Floor plan') : l('照片', '写真', 'Photo'),
        plan: x.kind === 'floorplan',
        staged: x.stagedUrl && api.asset(x.stagedUrl),
      }))
    const empty = stagedSample(p)
    const real = samplePhotos(p)
    const drawn: Slide[] = real.map((x) => ({
      url: large ? x.large : x.small,
      label: l('示例照片', 'サンプル写真', 'Sample photo'),
      plan: false,
      room: x.kind === 'room',
    }))
    for (const x of homeGallery(p).filter((x) => !real.length || x.kind === 'plan'))
      drawn.push({
        svg: x.svg,
        label: names[x.kind],
        plan: x.kind === 'plan',
        room: x.kind === 'room',
      })
    if (empty)
      drawn.push({
        url: empty.empty,
        staged: empty.staged,
        label: l('空房示意', '空室イメージ', 'Empty room sample'),
        plan: false,
      })
    return drawn
  }, [p, api, lang, large])
}
export function Picture({ slide, spare }: { slide: Slide; spare?: Slide }) {
  const dark = useDark()
  const [failed, fail] = useState<string>()
  const shown = slide.url && failed === slide.url && spare ? spare : slide
  if (shown.svg && Platform.OS !== 'web')
    return (
      <SvgXml
        xml={shown.svg}
        width="100%"
        height="100%"
        preserveAspectRatio={shown.plan ? 'xMidYMid meet' : 'xMidYMid slice'}
      />
    )
  return (
    <Image
      style={[styles.fill, dark && { opacity: 0.86 }]}
      resizeMode={shown.plan ? 'contain' : 'cover'}
      source={
        shown.url && /^\/(photos|rooms)\/[a-z0-9-]+\.webp$/.test(shown.url)
          ? stockImage(shown.url)
          : { uri: shown.url ?? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(shown.svg ?? '') }
      }
      onError={() => setTimeout(() => fail(slide.url), 0)}
      accessibilityLabel={shown.label}
    />
  )
}
/** The cover only, for small lists. */
export function NativeAtlasPhoto({
  p,
  large = false,
  tiny = false,
}: {
  p: Property
  large?: boolean
  tiny?: boolean
}) {
  const slides = useSlides(p, large)
  const spare = useMemo(() => ({ ...homeGallery(p)[0]!, label: '', plan: false }), [p])
  return (
    <View style={styles.fill}>
      <Picture slide={slides[0]!} spare={spare} />
      {!tiny && !p.photos.length && <Text style={[styles.badge, styles.high]}>{slides[0]!.label}</Text>}
    </View>
  )
}
/** Swipe through every picture. The next one is drawn only when it is about to be seen. */
export function NativeGallery({
  p,
  press,
  large,
  small,
  initial = 0,
  inset = 0,
}: {
  initial?: number
  inset?: number
  p: Property
  press: (i: number) => void
  /** Too narrow for the dots beside a label. */
  small?: boolean
  large?: boolean
}) {
  const slides = useSlides(p, large)
  const spare = useMemo(() => ({ ...homeGallery(p)[0]!, label: '', plan: false }), [p])
  const [size, measure] = useState({ width: 0, height: 0 })
  const ref = useRef<Scroller>(null)
  const clamp = (i: number) => Math.max(0, Math.min(slides.length - 1, i))
  const [spot, set] = useState({ id: p.id, at: clamp(initial) })
  const at = spot.id === p.id ? clamp(spot.at) : clamp(initial)
  const current = useRef(at)
  current.current = at
  // Restore the chosen slide after a size change or opening the full-screen viewer.
  useLayoutEffect(() => {
    if (size.width) ref.current?.scrollTo({ x: current.current * size.width, y: 0, animated: false })
  }, [p.id, size.width])
  const { lang } = useApp()
  const l = pick(lang)
  const [furnished, furnish] = useState(false)
  const now = slides[at]
  return (
    <View
      style={styles.fill}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout
        measure({ width, height })
      }}
    >
      {!size.width ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={p.title}
          onPress={() => press(at)}
          style={styles.fill}
        >
          {now && <Picture slide={now} spare={spare} />}
        </Pressable>
      ) : (
        <ScrollView
          key={p.id + '-' + size.width}
          ref={ref}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={(e) => {
            if (!size.width) return
            const next = clamp(Math.round(e.nativeEvent.contentOffset.x / size.width))
            if (next !== at) set({ id: p.id, at: next })
          }}
        >
          {slides.map((slide, i) => (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={p.title}
              aria-hidden={i !== at}
              importantForAccessibility={i === at ? 'yes' : 'no-hide-descendants'}
              onPress={() => press(i)}
              style={size.width ? size : styles.fill}
            >
              {Math.abs(i - at) <= 1 && (
                <Picture
                  slide={furnished && slide.staged ? { ...slide, url: slide.staged } : slide}
                  spare={spare}
                />
              )}
            </Pressable>
          ))}
        </ScrollView>
      )}
      <Text style={[styles.badge, large ? { bottom: 8 + inset } : styles.high]}>
        {furnished && now?.staged
          ? l('AI 图，家具不含在内', 'AI画像・家具は付きません', 'AI image, furniture not included')
          : now?.label}
      </Text>
      {large && now?.staged && (
        <View style={styles.stage}>
          {[false, true].map((v) => (
            <Pressable
              key={String(v)}
              accessibilityRole="button"
              accessibilityState={{ selected: furnished === v }}
              onPress={() => furnish(v)}
              style={[styles.stageItem, furnished === v && { backgroundColor: 'rgb(255,255,255)' }]}
            >
              <RawText
                style={{ fontSize: 13, fontWeight: '600', color: furnished === v ? '#143441' : 'white' }}
              >
                {v ? l('摆上家具', '家具を配置', 'Furnished') : l('原图', '元の写真', 'Original')}
              </RawText>
            </Pressable>
          ))}
        </View>
      )}
      {slides.length > 1 && !small && (
        <View style={[styles.dots, { bottom: 12 + inset }]} pointerEvents="none">
          {slides.map((_, i) => (
            <View key={i} style={[styles.dot, i === at && styles.on]} />
          ))}
        </View>
      )}
    </View>
  )
}
const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%', backgroundColor: '#f0eee8' },
  badge: {
    position: 'absolute',
    left: 6,
    color: 'white',
    backgroundColor: '#183632b0',
    fontSize: 9.5,
    lineHeight: 15,
    borderRadius: 4,
    overflow: 'hidden',
    paddingHorizontal: 5,
  },
  high: { top: 6 },
  stage: {
    position: 'absolute',
    bottom: 24,
    alignSelf: 'center',
    flexDirection: 'row',
    borderRadius: 20,
    padding: 3,
    backgroundColor: '#0e2729cc',
  },
  stageItem: { paddingHorizontal: 14, minHeight: 34, justifyContent: 'center', borderRadius: 18 },
  dots: { position: 'absolute', right: 7, bottom: 10, flexDirection: 'row', gap: 4 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.56)' },
  on: { backgroundColor: 'rgb(255,255,255)', width: 11 },
})
