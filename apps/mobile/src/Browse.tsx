import { useState } from 'react'
import { View, Text, Pressable, TextInput } from 'react-native'
import { NativeAtlasPhoto } from './NativeAtlasPhoto'
import { guides, localized, type School, yen, type Property } from '@iesora/shared'
import { useApp, useLoad, ui, Ionicons, Button, Art, Wait, Sheet, color } from './base'
import { atlasLabels, green, muted } from './NativeAtlasTexts'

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
        color={saved ? color.orange : inline ? muted : color.ink}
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
          style={[ui.tag, tag === 'noKeyMoney' && { color: color.deep, backgroundColor: '#fff1e7' }]}
          key={tag}
        >
          {t(tag)}
        </Text>
      ))}
    </View>
  )
}
export function Card({ p, compact = false }: { p: Property; compact?: boolean }) {
  const { t, open } = useApp()
  return (
    <View style={compact ? { width: '48%' } : { width: '100%' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={p.title}
        onPress={() => open(p)}
        style={({ pressed }) => [ui.tight, pressed && { opacity: 0.85 }]}
      >
        <View style={[ui.img, compact && { aspectRatio: 1.22 }]}>
          <NativeAtlasPhoto p={p} />
          <View
            style={{
              position: 'absolute',
              top: 9,
              left: 8,
              borderRadius: 7,
              paddingVertical: 4,
              paddingHorizontal: 7,
              backgroundColor: '#14324be0',
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: '600', color: 'white' }}>
              {p.layout} · {p.sizeSqm} m²
            </Text>
          </View>
        </View>
        <Text style={[ui.h3, { marginTop: 5 }]}>{p.title}</Text>
        <Text style={ui.muted}>
          <Ionicons name="train-outline" size={14} /> {p.nearestStation} · {t('walk')} {p.walkMin}{' '}
          {t('minUnit')}
        </Text>
        {!compact && (
          <Text style={ui.muted}>
            <Ionicons name="school-outline" size={15} /> {p.school}
          </Text>
        )}
        <Text style={ui.muted}>
          <Text style={[ui.price, compact && { fontSize: 19 }]}>{yen(p.monthly)}</Text> / {t('month')}
        </Text>
        <Text style={ui.muted}>
          {t('includeFee')} {yen(p.mgmtFee)}
        </Text>
        <Text style={[ui.muted, { color: color.ink }]}>
          {p.commute
            ? t('commute') + ' · ' + t('approx') + p.commute.walkMin + t('minUnit')
            : p.initialTotal != null
              ? t(p.unconfirmedCount ? 'partial' : 'initial') + ' ' + yen(p.initialTotal)
              : t('monthly') + ' ' + yen(p.monthly)}
        </Text>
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
        { borderRadius: 14, backgroundColor: 'white', padding: 6, paddingLeft: 11, gap: 6 },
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
export function Home() {
  const { lang, t, navigate, open } = useApp()
  const resource = useLoad('home', (api) => api.properties({ sort: 'newest' }))
  const schools = useLoad('popular', (api) => api.get<{ items: School[] }>('/schools?limit=3'))
  const [q, change] = useState('')
  const [story, setStory] = useState<number>()
  const go = (q: string) => navigate({ tab: 'rentals', q })
  const guide = story === undefined ? undefined : guides[lang][story]
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => navigate({ tab: 'rentals' })}
        style={({ pressed }) => [
          ui.between,
          {
            backgroundColor: green,
            borderRadius: 14,
            minHeight: 54,
            paddingHorizontal: 16,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <Ionicons name="map-outline" color="white" size={23} />
        <Text style={[ui.h3, ui.flex, { color: 'white' }]}>{atlasLabels(lang).browse}</Text>
        <Ionicons name="chevron-forward" color="white" size={18} />
      </Pressable>
      <View style={{ borderRadius: 20, overflow: 'hidden', backgroundColor: color.sky }}>
        <View style={{ padding: 16, gap: 12 }}>
          <Text style={ui.h1}>{t('hero')}</Text>
          <Search value={q} change={change} search={() => go(q)} />
          <View style={ui.row}>
            <Text style={ui.label}>{t('popular')}</Text>
            {schools.data?.items.map((s) => (
              <Pressable
                key={s.id}
                accessibilityRole="button"
                hitSlop={6}
                onPress={() => navigate({ tab: 'rentals', id: s.id })}
              >
                <Text style={ui.muted}>{localized(s, lang)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={{ width: '100%', aspectRatio: 2.42 }}>
          <Art id={-1} />
        </View>
      </View>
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
            {p.nearestStation} · {yen(p.monthly)}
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
      <View style={ui.box}>
        <Search value={q} change={set} search={() => search(q)} />
      </View>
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
