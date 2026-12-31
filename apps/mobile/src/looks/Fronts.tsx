import { useMemo, useState, type ReactNode } from 'react'
import {
  Image,
  StyleSheet,
  useWindowDimensions,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native'
import {
  countHomes,
  lineColor,
  lineName,
  localized,
  nextSearch,
  pick,
  queryString,
  railStop,
  readBudget,
  readFilter,
  routes,
  stationName,
  varied,
  yen,
  type Property,
  type School,
} from '@iesora/shared'
import { Pressable, ScrollView, Text, View, useSkin } from '../native'
import { Button, ui, useApp } from '../base'
import { NativeAtlasPhoto } from '../NativeAtlasPhoto'
import { MAP } from '../session'
import { Choice, Drawing } from './parts'
import { hexToRgb, SunRoom, SunTag } from './Sun'

type Part = 'school' | 'rent' | 'trip'
type Ask = {
  school?: School
  field: (part: Part, style?: StyleProp<TextStyle>, box?: StyleProp<ViewStyle>) => ReactNode
  search: () => void
  see: string
}
function useAsk(schools: School[], homes?: Property[]): Ask {
  const { lang, navigate } = useApp()
  const l = pick(lang)
  const [id, setSchool] = useState('')
  const [rent, setRent] = useState(80000)
  const [trip, setTrip] = useState(30)
  const school =
    schools.find((s) => s.id === id) ?? schools.find((s) => s.nameJa === '早稲田大学') ?? schools[0]
  const query = nextSearch(new URLSearchParams(), {
    schoolId: school?.id ?? '',
    rentMax: String(rent),
    tripMax: String(trip),
  }).toString()
  const count = useMemo(() => {
    if (!homes || !school) return
    const params = new URLSearchParams(query)
    return countHomes(homes, readFilter(params, schools), readBudget(params)).fit
  }, [homes, schools, school, query])
  return {
    school,
    search: () => navigate({ tab: 'rentals', query }),
    see:
      count === undefined
        ? l('找房', '探す', 'Search')
        : l('看 ' + count + ' 套', count + '件を見る', 'See ' + count + ' homes'),
    field: (part, style, box) =>
      part === 'school' ? (
        <Choice
          {...{ style, box }}
          label={l('学校', '学校', 'School')}
          value={school?.id ?? ''}
          set={setSchool}
          options={schools.map((s) => [s.id, localized(s, lang)] as const)}
        />
      ) : part === 'rent' ? (
        <Choice
          {...{ style, box }}
          label={l('每月最多', '家賃の上限', 'Monthly limit')}
          value={rent}
          set={setRent}
          options={[50, 60, 70, 80, 90, 100, 120].map(
            (n) => [n * 1000, l(n / 10 + ' 万', n / 10 + '万円', '¥' + n + 'k')] as const,
          )}
        />
      ) : (
        <Choice
          {...{ style, box }}
          label={l('到校最多', '通学時間', 'Longest commute')}
          value={trip}
          set={setTrip}
          options={[15, 20, 30, 40, 50, 60].map((n) => [n, l(n + ' 分钟', n + '分', n + ' min')] as const)}
        />
      ),
  }
}
type Props = { ask: Ask; homes: Property[] }
/** The first screen, laid out differently in each appearance. */
export function Front({ homes, schools }: { homes?: Property[]; schools: School[] }) {
  const ask = useAsk(schools, homes)
  const { look } = useSkin()
  const Page = { a: FrontA, b: FrontB, c: FrontC, d: FrontD }[look]
  // It reaches the edges of the screen; the page around it has a margin.
  return (
    <View style={{ marginHorizontal: -18, marginTop: -12 }}>
      <Page ask={ask} homes={homes ?? []} />
    </View>
  )
}
const Title = ({ lines, style }: { lines: string[]; style?: StyleProp<TextStyle> }) => (
  <Text accessibilityRole="header" style={[ui.h1, { fontSize: 42, lineHeight: 52 }, style]}>
    {lines.join('\n')}
  </Text>
)
function Hero({ height }: { height: number }) {
  const { dark } = useSkin()
  return (
    <View style={[StyleSheet.absoluteFill, { height, overflow: 'hidden' }]}>
      <Image
        source={{ uri: MAP.replace(/\/+$/, '') + '/photos/room-16.webp' }}
        style={{ width: '100%', height: '100%' }}
        resizeMode="cover"
        accessible={false}
      />
      {dark && <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(14,20,34,0.62)' }]} />}
    </View>
  )
}
/** Words and choices on one line, wrapping where they must. */
const Line = ({ children }: { children: ReactNode }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 7 }}>
    {children}
  </View>
)
function FrontA({ ask, homes }: Props) {
  const { lang, open } = useApp()
  const { height } = useWindowDimensions()
  const l = pick(lang)
  const tall = Math.max(330, Math.min(500, height * 0.54))
  const word: TextStyle = { fontFamily: 'display', fontSize: 23, lineHeight: 38, color: '--ink' }
  const say = (before: string, part: Part, after: string) => (
    <Line key={part}>
      {!!before && <Text style={word}>{before}</Text>}
      {ask.field(part, [word, { color: '--link' }], { borderBottomWidth: 2, borderColor: '--link' })}
      {!!after && <Text style={word}>{after}</Text>}
    </Line>
  )
  const lines = [l('住进', '光の入る', 'Rooms'), l('有光的地方', '部屋に住む', 'with light')]
  const line = { fontSize: 44, lineHeight: 52 }
  return (
    <View>
      <View style={{ height: tall }}>
        <Hero height={tall} />
        {lang === 'en' ? (
          <Title lines={lines} style={{ margin: 24 }} />
        ) : (
          <View
            accessible
            accessibilityRole="header"
            accessibilityLabel={lines.join('')}
            style={{ flexDirection: 'row-reverse', alignSelf: 'flex-start', gap: 14, margin: 24 }}
          >
            {lines.map((x) => (
              <Text key={x} style={[ui.h1, line, { width: 48, textAlign: 'center' }]}>
                {[...x].join('\n')}
              </Text>
            ))}
          </View>
        )}
      </View>
      <View style={{ padding: 22, gap: 10 }}>
        {lang === 'zh'
          ? [say('我在', 'school', '上学'), say('每月', 'rent', '以内'), say('', 'trip', '到学校')]
          : lang === 'ja'
            ? [say('', 'school', 'に通う'), say('家賃は', 'rent', 'まで'), say('学校まで', 'trip', '')]
            : [
                say('I study at', 'school', ''),
                say('up to', 'rent', 'a month'),
                say('within', 'trip', 'of campus'),
              ]}
        <View style={{ alignSelf: 'flex-start', marginTop: 10 }}>
          <Button label={ask.see} icon="arrow-forward" action={ask.search} />
        </View>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 18, paddingHorizontal: 22, paddingBottom: 8 }}
      >
        {varied(homes.slice(4), 4).map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            accessibilityLabel={p.title + ' · ' + yen(p.monthly)}
            onPress={() => open(p)}
            style={{ width: 118, gap: 6 }}
          >
            <SunRoom orientation={p.orientation} plain style={{ width: 118, height: 118 }} />
            <Text numberOfLines={1} style={ui.muted}>
              {p.title}
            </Text>
            <Text style={[ui.price, { fontSize: 18, lineHeight: 24 }]}>{yen(p.monthly)}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  )
}
function FrontB({ ask, homes }: Props) {
  const { lang, open } = useApp()
  const { height } = useWindowDimensions()
  const l = pick(lang)
  const n = homes.length || ''
  const tall = Math.max(370, Math.min(480, height * 0.54))
  const value: TextStyle = { fontSize: 18, lineHeight: 26, fontWeight: '700', color: '--ink' }
  const cell = (name: string, part: Part) => (
    <View style={ui.flex}>
      <Text style={ui.muted}>{name}</Text>
      {ask.field(part, value)}
    </View>
  )
  return (
    <View>
      <Hero height={tall} />
      <View style={{ height: tall - 130, padding: 18, paddingTop: 26, gap: 8 }}>
        <Title
          lines={[
            l('找一间，', '日の入る', 'Find a room'),
            l('有太阳的房', '部屋を探す', 'with sun in it'),
          ]}
        />
        <Text style={[ui.text, { maxWidth: 330, fontWeight: '500' }]}>
          {l(
            n + ' 套，每套都写着几点有太阳、几分钟到学校',
            '全' + n + '件。日の入る時間と通学時間がわかります',
            n + ' homes, each with its hours of sun and minutes to campus',
          )}
        </Text>
      </View>
      <View
        style={{
          marginHorizontal: 16,
          padding: 20,
          gap: 16,
          borderRadius: 26,
          backgroundColor: '--panel',
          boxShadow: '0px 14px 34px rgba(20,48,106,0.2)',
        }}
      >
        <View style={{ flexDirection: 'row' }}>{cell(l('学校', '学校', 'School'), 'school')}</View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {cell(l('每月最多', '家賃の上限', 'Monthly'), 'rent')}
          {cell(l('到学校', '通学', 'Commute'), 'trip')}
        </View>
        <Button label={ask.see} mode="accent" action={ask.search} />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 14, paddingHorizontal: 16, paddingTop: 26, paddingBottom: 6 }}
      >
        {varied(homes.slice(4), 4).map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            accessibilityLabel={p.title + ' · ' + yen(p.monthly)}
            onPress={() => open(p)}
            style={{ width: 240, gap: 3 }}
          >
            <View style={{ height: 156, borderRadius: 18, overflow: 'hidden', marginBottom: 5 }}>
              <NativeAtlasPhoto p={p} />
              <SunTag p={p} corner />
            </View>
            <Text style={ui.price}>{yen(p.monthly)}</Text>
            <Text numberOfLines={1} style={ui.muted}>
              {p.title}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  )
}
/** What can be seen through each of the nine windows. */
const scenes = (edge: string, pop: string) => [
  `<circle cx="25" cy="42" r="9" fill="${pop}"/><path d="M14 58h22l-3 10H17z" fill="${edge}"/>`,
  `<path d="M10 24h30M16 24v18h8V24M29 24v14h8V24" stroke="${edge}" stroke-width="3" fill="#2f6bff"/>`,
  `<path d="M12 46h26v16H12z" fill="${edge}"/><circle cx="25" cy="34" r="8" fill="#fff6e0"/>`,
  `<path d="M25 66V42M25 46c-14-2-12-16-12-16s12 0 12 14c0-14 12-14 12-14s2 16-12 18" fill="#1a9b5a" stroke="${edge}" stroke-width="2"/>`,
  `<path d="M12 60q4-18 13-18t13 18zM15 46l2-10 6 6M35 46l-2-10-6 6" fill="${edge}"/>`,
  `<g stroke="${edge}" stroke-width="2.5"><path d="M12 30h26v34H12z" fill="#ffc91f"/><path d="M17 38h16M17 45h16M17 52h10"/></g>`,
  `<circle cx="25" cy="40" r="11" fill="#ffc91f" stroke="${edge}" stroke-width="2.5"/>`,
  `<path d="M10 62V48h30v14M10 54h30" fill="${pop}" stroke="${edge}" stroke-width="2.5"/>`,
  `<g fill="${edge}"><path d="M18 62V34l14-6v28" fill="none" stroke="${edge}" stroke-width="3.5"/><circle cx="14" cy="62" r="5"/><circle cx="28" cy="56" r="5"/></g>`,
]
const paneAt = (i: number) => [28 + (i % 3) * 74, 52 + Math.floor(i / 3) * 96] as const
function FrontC({ ask, homes }: Props) {
  const { lang, open } = useApp()
  const { ink: c, dark } = useSkin()
  const { width } = useWindowDimensions()
  const l = pick(lang)
  const rooms = useMemo(() => varied(homes, 9), [homes])
  const [on, look] = useState(0)
  const shown = rooms[on]
  const wide = Math.min(width, 790) * 0.66,
    unit = wide / 272
  const fills = dark
    ? ['#ffd95a', '#20205c', '#20205c', '#ffd95a']
    : ['#ffc91f', '#fff6e0', '#ff5a36', '#bfe0ff']
  const drawn = scenes(c.edge, c.pop)
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -14 272 362"><path d="M10 40L130 -6L250 40V352H10Z" fill="${dark ? '#2d2d78' : '#fff6e0'}" stroke="${c.edge}" stroke-width="4"/>${rooms
    .map((_, i) => {
      const [x, y] = paneAt(i),
        lit = i === on
      return `<g transform="translate(${x} ${y})"><path d="M0 76V28a27.5 28 0 0 1 55 0V76Z" fill="${lit ? (dark ? '#fff2b8' : '#ffffff') : fills[i % 4]}" stroke="${c.edge}" stroke-width="${lit ? 6 : 3.4}"/><g fill="none" transform="translate(2 4)">${drawn[i]}</g><path d="M-4 77h64" stroke="${c.edge}" stroke-width="6"/></g>`
    })
    .join('')}</svg>`
  const word: TextStyle = { fontSize: 19, lineHeight: 28, fontWeight: '900', color: '--sun-ink' }
  const under: ViewStyle = { borderBottomWidth: 3, borderColor: '--sun-ink' }
  return (
    <View style={{ backgroundColor: '--bar', paddingHorizontal: 20, paddingTop: 26, paddingBottom: 26 }}>
      <Title
        lines={[l('在东京，', '東京で、', 'In Tokyo,'), l('租一扇晴天', '晴れを借りる', 'rent a blue sky')]}
        style={{ color: 'rgb(255,246,224)', fontStyle: 'italic' }}
      />
      <View style={{ width: wide, height: (wide * 362) / 272, alignSelf: 'center', marginTop: 14 }}>
        <Drawing xml={xml} style={StyleSheet.absoluteFill as ViewStyle} />
        {rooms.map((p, i) => {
          const [x, y] = paneAt(i)
          return (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityState={{ selected: i === on }}
              accessibilityLabel={p.title + ' · ' + yen(p.monthly)}
              onPress={() => (i === on ? open(p) : look(i))}
              style={{
                position: 'absolute',
                left: (x + 6) * unit,
                top: (y + 14) * unit,
                width: 55 * unit,
                height: 80 * unit,
              }}
            />
          )
        })}
      </View>
      <View
        style={{
          marginTop: -20,
          padding: 17,
          gap: 16,
          borderWidth: 4,
          borderColor: '--edge',
          borderRadius: 24,
          backgroundColor: '--sun',
          boxShadow: '6px 7px 0px --edge',
        }}
      >
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 8 }}>
          {ask.field('school', word, under)}
          {ask.field('rent', word, under)}
          {ask.field('trip', word, under)}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ask.see}
          onPress={ask.search}
          style={({ pressed }) => ({
            minHeight: 50,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 99,
            backgroundColor: '--sun-ink',
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Text style={{ color: 'rgb(255,246,224)', fontSize: 17, fontWeight: '900' }}>{ask.see}</Text>
        </Pressable>
      </View>
      {shown && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={l('窗后面：', '窓の向こう：', 'Behind the window: ') + shown.title}
          onPress={() => open(shown)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 26 }}
        >
          <View
            style={{
              width: 142,
              height: 100,
              borderWidth: 4,
              borderColor: '--edge',
              borderRadius: 18,
              overflow: 'hidden',
            }}
          >
            <NativeAtlasPhoto p={shown} />
          </View>
          <View style={[ui.flex, { gap: 5 }]}>
            <Text style={[ui.price, { fontSize: 28, lineHeight: 34, color: 'rgb(255,246,224)' }]}>
              {yen(shown.monthly)}
            </Text>
            <Text numberOfLines={1} style={{ color: 'rgb(255,246,224)', fontWeight: '600' }}>
              {shown.title}
            </Text>
            <SunTag p={shown} />
          </View>
        </Pressable>
      )}
    </View>
  )
}
function FrontD({ ask, homes }: Props) {
  const { lang, navigate } = useApp()
  const l = pick(lang)
  const lines = useMemo(() => (ask.school ? routes(homes, ask.school) : []), [homes, ask.school])
  const word: TextStyle = {
    fontFamily: 'display',
    fontSize: 31,
    lineHeight: 46,
    fontWeight: '900',
    color: '--ink',
  }
  const plate: TextStyle = { ...word, color: '--sun-ink' }
  const yellow: ViewStyle = { backgroundColor: '--sun', paddingHorizontal: 8 }
  const text = (s: string) => <Text style={word}>{s}</Text>
  const money = (n: number) =>
    l(+(n / 10000).toFixed(1) + '万', +(n / 10000).toFixed(1) + '万', '¥' + Math.round(n / 1000) + 'k')
  const rent = ask.field('rent', word, { borderBottomWidth: 4, borderColor: '--ink' })
  const school = ask.field('school', plate, yellow),
    trip = ask.field('trip', plate, yellow)
  return (
    <View style={{ paddingHorizontal: 18, paddingTop: 20, gap: 18 }}>
      <View accessibilityRole="header" style={{ gap: 6 }}>
        {lang === 'zh' ? (
          <>
            <Line>
              {text('从')}
              {school}
              {text('出发，')}
            </Line>
            <Line>
              {text('月付')}
              {rent}
              {text('内，')}
            </Line>
            <Line>
              {trip}
              {text('内到校')}
            </Line>
          </>
        ) : lang === 'ja' ? (
          <>
            <Line>
              {school}
              {text('から')}
            </Line>
            <Line>
              {text('家賃')}
              {rent}
            </Line>
            <Line>
              {trip}
              {text('以内')}
            </Line>
          </>
        ) : (
          <>
            <Line>
              {text('From')}
              {school}
            </Line>
            <Line>
              {rent}
              {text('a month,')}
            </Line>
            <Line>
              {text('in')}
              {trip}
            </Line>
          </>
        )}
      </View>
      <Button label={ask.see} mode="accent" icon="arrow-forward" action={ask.search} />
      {ask.school && lines.length > 0 && (
        <View>
          <View
            style={{
              alignSelf: 'flex-start',
              zIndex: 1,
              paddingHorizontal: 16,
              paddingVertical: 9,
              borderWidth: 4,
              borderColor: '--edge',
              backgroundColor: '--sun',
            }}
          >
            <Text style={{ fontSize: 17, fontWeight: '900', color: '--sun-ink' }}>
              {localized(ask.school, lang)}
            </Text>
          </View>
          {lines.map(({ line, stops }) => (
            <View key={line} style={{ paddingLeft: 56 }}>
              <View
                style={{
                  position: 'absolute',
                  left: 25,
                  top: 0,
                  bottom: 0,
                  width: 12,
                  backgroundColor: hexToRgb(lineColor(line)),
                }}
              />
              <Text style={[ui.label, { paddingTop: 14, paddingBottom: 2 }]}>{lineName(line)}</Text>
              {stops.map((s) => (
                <Pressable
                  key={s.name}
                  accessibilityRole="button"
                  accessibilityLabel={
                    stationName(s.name, lang) +
                    ' · ' +
                    money(s.rent) +
                    ' · ' +
                    s.minutes +
                    l(' 分', '分', ' min')
                  }
                  onPress={() =>
                    navigate({
                      tab: 'rentals',
                      query: queryString({
                        schoolId: ask.school?.id,
                        q: railStop(s.name)?.nameJa ?? s.name,
                      }),
                    })
                  }
                  style={[ui.between, { minHeight: 56 }]}
                >
                  <View
                    style={{
                      position: 'absolute',
                      left: -39,
                      width: 28,
                      height: 28,
                      borderRadius: 14,
                      borderWidth: 6,
                      borderColor: '--ink',
                      backgroundColor: '--panel',
                    }}
                  />
                  <Text style={[ui.h3, ui.flex]}>{stationName(s.name, lang)}</Text>
                  <Text style={[ui.price, { fontSize: 24, lineHeight: 32 }]}>{money(s.rent)}</Text>
                  <Text style={[ui.muted, { width: 48, textAlign: 'right' }]}>
                    {l(s.minutes + ' 分', s.minutes + '分', s.minutes + ' min')}
                  </Text>
                </Pressable>
              ))}
            </View>
          ))}
        </View>
      )}
    </View>
  )
}
