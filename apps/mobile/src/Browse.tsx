import { useState } from 'react'
import { Image } from 'react-native'
import { View, Text, Pressable, TextInput, useDark } from './native'
import { AtlasBridge } from './AtlasBridge'
import { MAP } from './session'
import { NativeAtlasPhoto } from './NativeAtlasPhoto'
import {
  guides,
  innerTokyo,
  localized,
  type School,
  yen,
  type Property,
  nextSearch,
  pick,
  schoolOf,
  stopOf,
} from '@iesora/shared'
import { useApp, useLoad, ui, Ionicons, Button, Wait, Sheet, color } from './base'
import { atlasLabels, muted } from './NativeAtlasTexts'
import { AreaGuide } from './Areas'
import { Front } from './looks/Fronts'
import { SunTag } from './looks/Sun'
import { NewsBar } from './NativePlans'

export function SaveHome({ p, inline = false }: { p: Property; inline?: boolean }) {
  const { t, user, favorites, toggle } = useApp()
  if (user && user.role !== 'student') return null
  const saved = favorites.has(p.id)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(saved ? 'remove' : 'favorite') + ' · ' + p.title}
      onPress={() => toggle(p)}
      hitSlop={inline ? 8 : undefined}
      style={
        inline
          ? { padding: 2 }
          : {
              position: 'absolute',
              right: 12,
              top: 12,
              backgroundColor: '#fff',
              borderRadius: 20,
              padding: 9,
            }
      }
    >
      <Ionicons
        name={saved ? 'heart' : 'heart-outline'}
        color={saved ? '#d9533a' : inline ? muted : color.ink}
        size={inline ? 19 : 20}
      />
    </Pressable>
  )
}
export function Tags({ p }: { p: Property }) {
  const { t } = useApp()
  return (
    <View style={ui.row}>
      {p.tags.map((tag) => (
        <Text
          style={[ui.tag, tag === 'noKeyMoney' && { color: color.deep, backgroundColor: '#e7f5ef' }]}
          key={tag}
        >
          {t(tag)}
        </Text>
      ))}
    </View>
  )
}
export function Card({ p, compact = false }: { p: Property; compact?: boolean }) {
  const { lang, t, open } = useApp()
  return (
    <View style={compact ? { width: '48%' } : { width: '100%' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={p.title}
        onPress={() => open(p)}
        style={({ pressed }) => [ui.tight, pressed && { opacity: 0.85 }]}
      >
        <View style={[ui.img, compact && { aspectRatio: 1.12 }]}>
          <NativeAtlasPhoto p={p} />
          <SunTag p={p} corner />
        </View>
        <Text style={[ui.muted, { marginTop: 4 }]} numberOfLines={1}>
          <Text style={[ui.price, compact && { fontSize: 18 }]}>{yen(p.monthly)}</Text> / {t('month')}
        </Text>
        <Text style={[ui.text, { fontWeight: '500' }]} numberOfLines={1}>
          {p.title}
        </Text>
        <Text style={ui.muted} numberOfLines={1}>
          {p.layout} · {p.sizeSqm} m² · {t('walk')} {p.walkMin} {t('minUnit')}
        </Text>
        <Text style={ui.muted} numberOfLines={1}>
          <Ionicons name="train-outline" size={13} /> {stopOf(p, lang)}
          {!compact && ' · ' + schoolOf(p, lang)}
        </Text>
        {!compact && (
          <Text style={[ui.muted, { color: color.ink }]}>
            {p.commute
              ? t('commute') + ' · ' + t('approx') + p.commute.walkMin + t('minUnit')
              : p.initialTotal != null
                ? t(p.unconfirmedCount ? 'partial' : 'initial') + ' ' + yen(p.initialTotal)
                : t('monthly') + ' ' + yen(p.monthly)}
          </Text>
        )}
        {!compact && <Tags p={p} />}
      </Pressable>
      <SaveHome p={p} />
    </View>
  )
}
function Search({
  value,
  change,
  search,
}: {
  value: string
  change: (s: string) => void
  search: () => void
}) {
  const { t } = useApp()
  return (
    <View
      style={[
        ui.between,
        {
          borderRadius: 26,
          borderWidth: 1,
          borderColor: color.line,
          backgroundColor: 'white',
          padding: 5,
          paddingLeft: 15,
          gap: 7,
        },
      ]}
    >
      <Ionicons name="search-outline" size={18} color={color.muted} />
      <TextInput
        style={[ui.flex, { height: 37, fontSize: 14, color: color.ink }]}
        returnKeyType="search"
        accessibilityLabel={t('searchHint')}
        value={value}
        placeholderTextColor="#768995"
        placeholder={t('searchHint')}
        onChangeText={change}
        onSubmitEditing={search}
      />
      <Button label={t('search')} action={search} mode="accent" />
    </View>
  )
}
/** The live map on the first page, with a photo of the home being looked at. */
function HomeMap({ rows }: { rows: Property[] }) {
  const { lang, t, navigate, open } = useApp()
  const dark = useDark()
  const [id, select] = useState<string>()
  const home = rows.find((p) => p.id === id) ?? rows[0]
  const all = () => navigate({ tab: 'rentals' })
  return (
    <View style={{ borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: '--line-strong' }}>
      <View style={{ height: 300 }}>
        <AtlasBridge
          properties={rows}
          selected={home?.id}
          budget={{}}
          mode="monthly"
          expanded={false}
          detail
          dark={dark}
          start={innerTokyo}
          onSelect={select}
          onMode={() => {}}
          onArea={() => {}}
          onExpand={all}
          onList={all}
        />
      </View>
      {home && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={home.title + ' · ' + yen(home.monthly)}
          onPress={() => open(home)}
          style={{ flexDirection: 'row', backgroundColor: 'white' }}
        >
          <View style={{ width: 112, height: 88 }}>
            <NativeAtlasPhoto p={home} />
          </View>
          <View style={[ui.flex, { paddingHorizontal: 13, justifyContent: 'center' }]}>
            <Text style={ui.muted}>
              <Text style={[ui.price, { fontSize: 18 }]}>{yen(home.monthly)}</Text> / {t('month')}
            </Text>
            <Text style={ui.muted} numberOfLines={1}>
              {home.title} · {home.layout} · {home.sizeSqm} m²
            </Text>
            <Text style={ui.muted} numberOfLines={1}>
              {stopOf(home, lang)} · {t('walk')} {home.walkMin} {t('minUnit')}
            </Text>
          </View>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={all}
        style={({ pressed }) => [
          ui.between,
          { padding: 14, borderTopWidth: 1, borderColor: color.line, opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <Ionicons name="map-outline" color={color.deep} size={20} />
        <Text style={[ui.label, ui.flex]}>{atlasLabels(lang).browse}</Text>
        <Ionicons name="chevron-forward" color={color.muted} size={18} />
      </Pressable>
    </View>
  )
}
const none: School[] = []
export function Home() {
  const { lang, t, navigate, open } = useApp()
  const resource = useLoad('home', (api) => api.properties({ sort: 'newest' }))
  const campus = useLoad('campus', (api) => api.all<School>('/schools?q='))
  const schools = useLoad('popular', (api) => api.get<{ items: School[] }>('/schools?limit=3'))
  const [q, change] = useState('')
  const [asking, ask] = useState(false)
  const [story, setStory] = useState<number>()
  const go = (q: string) => navigate({ tab: 'rentals', q })
  const guide = story === undefined ? undefined : guides[lang][story]
  const l = pick(lang)
  return (
    <>
      <Front homes={resource.data} schools={campus.data ?? none} />
      <Search value={q} change={change} search={() => go(q)} />
      <View style={[ui.row, { columnGap: 14 }]}>
        <Text style={ui.muted}>{t('popular')}</Text>
        {schools.data?.items.map((s) => (
          <Pressable
            key={s.id}
            accessibilityRole="button"
            hitSlop={6}
            onPress={() => navigate({ tab: 'rentals', id: s.id })}
          >
            <Text style={[ui.muted, { color: color.ink }]}>{localized(s, lang)}</Text>
          </Pressable>
        ))}
      </View>
      {resource.data && <HomeMap rows={resource.data} />}
      <Button
        mode="link"
        icon="compass-outline"
        label={l('不知道住哪？帮我选一带', 'エリアが決まらない方へ', 'Not sure where? Let us suggest')}
        action={() => ask(true)}
      />
      {asking && (
        <AreaGuide
          apply={(patch) =>
            navigate({ tab: 'rentals', query: nextSearch(new URLSearchParams(), patch).toString() })
          }
          close={() => ask(false)}
        />
      )}
      <NewsBar rows={resource.data} />
      <View style={ui.between}>
        <Text style={ui.h2}>{t('fresh')}</Text>
        <Button mode="link" label={t('more')} icon="arrow-forward" action={() => go('')} />
      </View>
      {resource.data ? (
        <View style={[ui.row, { justifyContent: 'space-between', alignItems: 'flex-start', rowGap: 23 }]}>
          {resource.data.slice(0, 4).map((p) => (
            <Card key={p.id} p={p} compact />
          ))}
        </View>
      ) : (
        <Wait {...resource} />
      )}
      <Pressable
        accessibilityRole="button"
        onPress={() => ask(true)}
        style={{ borderRadius: 20, overflow: 'hidden', aspectRatio: 1.25, justifyContent: 'flex-end' }}
      >
        <Image
          source={{ uri: MAP.replace(/\/+$/, '') + '/photos/town-01.webp' }}
          style={{ position: 'absolute', width: '100%', height: '100%' }}
          resizeMode="cover"
          accessible={false}
        />
        <View style={{ padding: 18, gap: 4, backgroundColor: 'rgba(8,22,28,0.66)' }}>
          <Text style={[ui.h2, { color: 'rgb(255,255,255)' }]}>
            {l('先选街区，再选房间', '部屋の前に、街を選ぶ', 'Choose the area first')}
          </Text>
          <Text style={[ui.muted, { color: 'rgba(255,255,255,0.86)' }]}>
            {l(
              '按学校、预算和通学时间，给你三个合适的地方。',
              '学校・予算・通学時間から、合う街を3つ提案します。',
              'Three places that fit your school, budget and commute.',
            )}
          </Text>
        </View>
      </Pressable>
      <Text style={ui.h2}>{t('news')}</Text>
      {guides[lang].map((g, i) => (
        <Pressable
          key={g.title}
          accessibilityRole="button"
          onPress={() => setStory(i)}
          style={[ui.between, ui.line]}
        >
          <Ionicons name="book-outline" size={20} color={color.deep} />
          <Text style={[ui.text, ui.flex]}>{g.title}</Text>
          <Ionicons name="chevron-forward" size={18} color={color.muted} />
        </Pressable>
      ))}
      <Text style={ui.h2}>{t('activity')}</Text>
      {resource.data?.slice(4, 7).map((p) => (
        <Pressable
          key={p.id}
          accessibilityRole="button"
          onPress={() => open(p)}
          style={[ui.between, ui.line]}
        >
          <Text style={ui.label}>{p.title}</Text>
          <Text style={ui.muted}>
            {stopOf(p, lang)} · {yen(p.monthly)}
          </Text>
        </Pressable>
      ))}
      {guide && (
        <Sheet title={t('tips')} close={() => setStory(undefined)}>
          <Text style={ui.h2}>{guide.title}</Text>
          <Text style={ui.text}>{guide.body}</Text>
        </Sheet>
      )}
    </>
  )
}
export function Schools() {
  const { t, lang, navigate } = useApp()
  const [q, set] = useState(''),
    [key, search] = useState('')
  const result = useLoad('campus' + key, (api) => api.all<School>('/schools?q=' + encodeURIComponent(key)))
  return (
    <>
      <Text style={ui.h1}>{t('schools')}</Text>
      <Search value={q} change={set} search={() => search(q)} />
      {!result.data ? (
        <Wait {...result} />
      ) : (
        result.data.map((s) => (
          <Pressable
            accessibilityRole="button"
            key={s.id}
            style={ui.box}
            onPress={() => navigate({ tab: 'rentals', id: s.id })}
          >
            <View style={ui.between}>
              <Text style={ui.h3}>{localized(s, lang)}</Text>
              <Ionicons name="chevron-forward" size={20} />
            </View>
            <Text style={ui.muted}>
              {s.nameJa} · {s.city} · {s.propertyCount} {t('found')}
            </Text>
          </Pressable>
        ))
      )}
    </>
  )
}
