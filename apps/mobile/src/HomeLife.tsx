import { useEffect, useMemo, useState } from 'react'
import { Image, Linking, Platform, Share } from 'react-native'
import * as Picker from 'expo-document-picker'
import { Directory, File, Paths } from 'expo-file-system'
import {
  askLabel,
  askLetter,
  fakeHelp,
  firstMonth,
  firstMonthText,
  floodSource,
  floodText,
  kindText,
  markText,
  negotiable,
  nightText,
  noteMarks,
  pick,
  placeKinds,
  rateText,
  rentLevel,
  rentLevelText,
  savingStars,
  starsText,
  stayCost,
  stayDefaults,
  yen,
  yuanText,
  type Ask,
  type Breakdown,
  type Note,
  type PlaceKind,
  type Property,
} from '@iesora/shared'
import {
  Button,
  Chip,
  color,
  Field,
  Ionicons,
  Pair,
  Sheet,
  ui,
  useApp,
  useLoad,
  useWork,
  Wait,
} from './base'
import { saveDevice, useDevice } from './device'
import { Pressable, Text, View } from './native'

/** Phones hand text to the share sheet; the browser build copies it. */
export async function copyOut(text: string) {
  if (Platform.OS === 'web') {
    await navigator.clipboard.writeText(text)
    return true
  }
  await Share.share({ message: text })
  return false
}
const parts = ['#10685e', '#5aa895', '#d9a441', '#7d9bb5', '#b98a7a']
export function MoneyPlan({ p, fees }: { p: Property; fees: Breakdown }) {
  const { lang } = useApp()
  const l = pick(lang)
  const [months, stay] = useState(12)
  const [date, enter] = useState(p.availableFrom?.slice(0, 10) ?? '')
  const [asking, ask] = useState(false)
  const rate = useLoad('rate', (a) => a.rate())
  if (!fees.items.length) return null
  const cost = stayCost(p, fees.items, months)
  const stars = savingStars(fees.items)
  const cny = (n: number) => (rate.data ? '  ' + yuanText(n, rate.data, lang) : '')
  const first = /^\d{4}-\d\d-\d\d$/.test(date) && Date.parse(date) ? firstMonth(p, date) : undefined
  const rows = [
    [l('房租和管理费', '家賃・管理費', 'Rent and management'), cost.rent],
    [l('入住时的一次性费用', '入居時の一時費用', 'One-time move-in charges'), cost.entry],
    [l('续约费', '更新料', 'Renewal fee'), cost.renewal],
    [l('保证公司续费', '保証会社の更新料', 'Guarantor renewal'), cost.guarantor],
    [l('火灾保险续保', '火災保険の更新', 'Insurance renewal'), cost.insurance],
  ] as const
  return (
    <View style={ui.box}>
      <Text style={ui.h3}>{l('住下来一共要多少', '住み続けた場合の総額', 'What a stay costs')}</Text>
      <View style={ui.row}>
        {[12, 24, 48].map((n) => (
          <Chip
            key={n}
            label={l(n / 12 + ' 年', n / 12 + '年', n / 12 + (n === 12 ? ' year' : ' years'))}
            selected={months === n}
            action={() => stay(n)}
          />
        ))}
      </View>
      <Text style={ui.muted}>
        <Text style={ui.price}>{yen(cost.average)}</Text> /{' '}
        {l('月（平均）', '月（平均）', 'month on average')}
        {cny(cost.average)}
      </Text>
      <View style={{ flexDirection: 'row', height: 9, borderRadius: 5, overflow: 'hidden', gap: 2 }}>
        {rows.map(
          ([k, n], i) => n > 0 && <View key={k} style={{ flexGrow: n, backgroundColor: parts[i] }} />,
        )}
      </View>
      {rows.map(([k, n]) => n > 0 && <Pair key={k} label={k} value={yen(n)} />)}
      <Pair bold label={l('总共', '合計', 'Total')} value={yen(cost.total)} />
      {!!cny(cost.total) && (
        <Text style={[ui.muted, { textAlign: 'right' }]}>{cny(cost.total).trim()}</Text>
      )}
      {cost.deposit > 0 && (
        <Text style={ui.muted}>
          {l(
            '押金 ' + yen(cost.deposit) + ' 另算，退租时退剩下的。',
            '敷金' + yen(cost.deposit) + 'は別途。退去時に精算されます。',
            'Deposit ' + yen(cost.deposit) + ' is separate and settled when you leave.',
          )}
        </Text>
      )}
      {cost.renewal + cost.guarantor + cost.insurance > 0 && (
        <Text style={ui.muted}>
          {l(
            '续约费按每 2 年 1 个月房租、保证公司每年 ' +
              yen(stayDefaults.guarantorYearly) +
              '、保险每 2 年 ' +
              yen(stayDefaults.insurance) +
              ' 估算，以合同为准。',
            '更新料は2年ごとに家賃1か月、保証会社は年' +
              yen(stayDefaults.guarantorYearly) +
              '、保険は2年' +
              yen(stayDefaults.insurance) +
              'で試算。契約書をご確認ください。',
            'Assumes one month’s rent every 2 years, ' +
              yen(stayDefaults.guarantorYearly) +
              ' a year for the guarantor and ' +
              yen(stayDefaults.insurance) +
              ' per 2 years of insurance. The lease decides.',
          )}
        </Text>
      )}
      {!cost.complete && (
        <Text style={ui.muted}>
          {l(
            '有费用还没确认，实际会更多。',
            '未確認の費用があり、実際はさらに増えます。',
            'Some charges are unconfirmed, so the real total is higher.',
          )}
        </Text>
      )}
      <Field
        label={l('打算哪天入住', '入居予定日', 'Move-in date')}
        placeholder="YYYY-MM-DD"
        maxLength={10}
        value={date}
        onChangeText={enter}
      />
      {first && <Text style={ui.text}>{firstMonthText(first, lang)}</Text>}
      {stars.stars > 0 && (
        <Text style={[ui.label, { color: color.orange }]}>
          {'★'.repeat(stars.stars) + '☆'.repeat(3 - stars.stars)}{' '}
          {starsText(stars.stars, stars.reasons, lang)}
        </Text>
      )}
      <Button
        mode="soft"
        icon="chatbubble-ellipses-outline"
        label={l('帮我写一段商量价钱的日文', '費用相談の文面を作る', 'Write a polite request in Japanese')}
        action={() => ask(true)}
      />
      {rate.data && <Text style={ui.muted}>{rateText(rate.data, lang)}</Text>}
      {asking && <AskSheet p={p} fees={fees} close={() => ask(false)} />}
    </View>
  )
}
function AskSheet({ p, fees, close }: { p: Property; fees: Breakdown; close: () => void }) {
  const { lang, toast } = useApp()
  const { run } = useWork()
  const l = pick(lang)
  const options = useMemo(() => negotiable(fees, p.rent), [fees, p.rent])
  const [keys, choose] = useState<Ask['key'][]>(() => options.slice(0, 2).map((a) => a.key))
  const letter = askLetter(p, keys)
  return (
    <Sheet
      title={l('商量价钱', '費用の相談', 'Ask for a better price')}
      close={close}
      foot={
        <Button
          wide
          mode="accent"
          icon="copy-outline"
          disabled={!keys.length}
          label={l('复制日文', '日本語をコピー', 'Copy the Japanese')}
          action={() =>
            void run(async () => {
              if (await copyOut(letter.ja)) toast(l('复制好了，贴到聊天里就行', 'コピーしました', 'Copied'))
            })
          }
        />
      }
    >
      <Text style={ui.muted}>
        {l(
          '一次挑一两样最容易谈成。真想租时再发。',
          '1〜2点に絞ると通りやすくなります。',
          'Ask for one or two things, and only when you mean to rent.',
        )}
      </Text>
      <View style={ui.row}>
        {options.map((a) => (
          <Chip
            key={a.key}
            label={askLabel(a, lang)}
            note={a.amount ? yen(a.amount) : undefined}
            selected={keys.includes(a.key)}
            action={() => choose(keys.includes(a.key) ? keys.filter((k) => k !== a.key) : [...keys, a.key])}
          />
        ))}
      </View>
      {keys.length > 0 && (
        <>
          <Text selectable style={ui.note}>
            {letter.ja}
          </Text>
          {lang === 'zh' && <Text style={ui.muted}>{letter.zh}</Text>}
        </>
      )}
    </Sheet>
  )
}
const icons: Record<
  PlaceKind,
  | 'storefront-outline'
  | 'basket-outline'
  | 'medkit-outline'
  | 'shirt-outline'
  | 'medical-outline'
  | 'shield-checkmark-outline'
> = {
  convenience: 'storefront-outline',
  supermarket: 'basket-outline',
  pharmacy: 'medkit-outline',
  laundry: 'shirt-outline',
  hospital: 'medical-outline',
  police: 'shield-checkmark-outline',
}
/** Daily life, flood depth, the walk home at night and the local rent level. */
export function Surroundings({ p }: { p: Property }) {
  const { lang } = useApp()
  const l = pick(lang)
  const near = useLoad('around/' + p.id, (api) => api.around(p.id))
  const others = useLoad('atlas-homes', (api) => api.all<Property>('/properties?mode=all&limit=50'))
  const level = others.data && rentLevel(p, others.data)
  const rent = level && rentLevelText(level, lang)
  const flood = near.data && floodText(near.data.flood, lang)
  return (
    <>
      <Text style={ui.h2}>{l('住在这里', '周辺の暮らし', 'Living here')}</Text>
      {!near.data || !flood ? (
        <Wait {...near} />
      ) : (
        <>
          <View style={[ui.box, { gap: 11 }]}>
            {placeKinds.map((kind) => {
              const first = near.data!.places.find((x) => x.kind === kind)
              return (
                <View key={kind} style={ui.between}>
                  <Ionicons name={icons[kind]} size={18} color={color.orange} />
                  <View style={ui.flex}>
                    <Text style={ui.label}>{kindText(kind, lang)}</Text>
                    {!!first?.name && (
                      <Text style={ui.muted} numberOfLines={1}>
                        {first.name}
                      </Text>
                    )}
                  </View>
                  <Text style={first ? ui.label : ui.muted}>
                    {first
                      ? l(
                          '走 ' + first.walkMin + ' 分',
                          '徒歩' + first.walkMin + '分',
                          first.walkMin + ' min',
                        )
                      : l('20 分钟内没有', '徒歩圏になし', 'None nearby')}
                  </Text>
                </View>
              )
            })}
          </View>
          <View style={ui.box}>
            <Text style={ui.h3}>{flood.title}</Text>
            <Text style={ui.text}>{flood.body}</Text>
            <Button
              mode="link"
              icon="open-outline"
              label={l('官方灾害地图', '重ねるハザードマップ', 'Official hazard map')}
              action={() => void Linking.openURL(floodSource)}
            />
          </View>
          <View style={ui.box}>
            <Text style={ui.h3}>{l('晚上回家', '夜の帰り道', 'Getting home at night')}</Text>
            {nightText(near.data, lang).map((x) => (
              <Text key={x} style={ui.text}>
                {x}
              </Text>
            ))}
          </View>
          {rent && (
            <View style={ui.box}>
              <Text style={ui.h3}>{rent.title}</Text>
              <Text style={ui.muted}>{rent.based}</Text>
            </View>
          )}
          <Text style={ui.muted}>
            {l(
              '店铺等来自 OpenStreetMap，水深来自国土地理院，步行为估算。',
              '施設：OpenStreetMap、浸水深：国土地理院。徒歩は目安です。',
              'Places: OpenStreetMap. Flood depth: GSI Japan. Walking times are estimates.',
            )}
          </Text>
        </>
      )}
    </>
  )
}
export function Stars({ value, set, label }: { value: number; set?: (n: number) => void; label: string }) {
  return (
    <View
      style={{ flexDirection: 'row', gap: set ? 6 : 1 }}
      accessibilityLabel={label + ' ' + value + '/5'}
    >
      {[1, 2, 3, 4, 5].map((n) => {
        const star = (
          <Ionicons name={n <= value ? 'star' : 'star-outline'} size={set ? 27 : 14} color="#d99a26" />
        )
        return set ? (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityLabel={label + ' ' + n}
            accessibilityState={{ selected: n === value }}
            hitSlop={4}
            onPress={() => set(n)}
          >
            {star}
          </Pressable>
        ) : (
          <View key={n}>{star}</View>
        )
      })}
    </View>
  )
}
/** Viewing photos stay in the app's own folder. */
const album = (id: string) => new Directory(Paths.document, 'notes', id)
const photosOf = (id: string) => {
  if (Platform.OS === 'web') return []
  const d = album(id)
  return d.exists
    ? d
        .list()
        .flatMap((f) => (f instanceof File ? [f.uri] : []))
        .sort()
    : []
}
const blank: Note = { text: '', stars: 0, marks: {}, at: '' }
export function HomeNotes({ p }: { p: Property }) {
  const { lang, toast } = useApp()
  const l = pick(lang)
  const { run, busy } = useWork()
  const note = useDevice().notes[p.id] ?? blank
  const [photos, setPhotos] = useState<string[]>([])
  useEffect(() => setPhotos(photosOf(p.id)), [p.id])
  const save = (patch: Partial<Note>) =>
    saveDevice((d) => ({
      notes: { ...d.notes, [p.id]: { ...blank, ...d.notes[p.id], ...patch, at: new Date().toISOString() } },
    }))
  const add = () =>
    run(async () => {
      const chosen = await Picker.getDocumentAsync({
        type: 'image/*',
        multiple: true,
        copyToCacheDirectory: true,
      })
      if (chosen.canceled) return
      try {
        const folder = album(p.id)
        if (!folder.exists) folder.create({ intermediates: true })
        chosen.assets
          .slice(0, 12 - photos.length)
          .forEach((x, i) =>
            new File(x.uri).copy(
              new File(folder, Date.now() + '-' + i + '.' + (x.name.split('.').pop() || 'jpg')),
            ),
          )
      } catch {
        toast(l('这台设备存不下照片了', '写真を保存できませんでした', 'Could not store the photo'))
      }
      setPhotos(photosOf(p.id))
    })
  return (
    <View style={ui.box}>
      <View style={ui.between}>
        <Text style={ui.h3}>{l('我的看房笔记', '内見メモ', 'My viewing notes')}</Text>
        <Text style={ui.muted}>{l('只有你看得到', '自分だけに表示', 'Only you can see this')}</Text>
      </View>
      <Stars
        value={note.stars}
        set={(n) => save({ stars: n === note.stars ? 0 : n })}
        label={l('打分', '評価', 'Rating')}
      />
      <View style={ui.row}>
        {noteMarks.map((m) => (
          <Chip
            key={m}
            label={markText(m, lang)}
            selected={!!note.marks[m]}
            action={() => save({ marks: { ...note.marks, [m]: !note.marks[m] } })}
          />
        ))}
      </View>
      <Field
        label={l('笔记', 'メモ', 'Notes')}
        placeholder={l(
          '比如：隔壁在施工，热水要等一分钟',
          '例：隣が工事中、お湯が出るまで1分',
          'e.g. building work next door, hot water takes a minute',
        )}
        multiline
        maxLength={1000}
        value={note.text}
        onChangeText={(text) => save({ text })}
      />
      {photos.length > 0 && (
        <View style={ui.row}>
          {photos.map((uri) => (
            <View key={uri}>
              <Image source={{ uri }} style={{ width: 88, height: 88, borderRadius: 10 }} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={l('删掉这张', '削除', 'Remove photo')}
                hitSlop={8}
                onPress={() => {
                  new File(uri).delete()
                  setPhotos(photosOf(p.id))
                }}
                style={{ position: 'absolute', right: 4, top: 4 }}
              >
                <Ionicons name="close-circle" size={20} color="white" />
              </Pressable>
            </View>
          ))}
        </View>
      )}
      {Platform.OS !== 'web' && photos.length < 12 && (
        <Button
          mode="soft"
          icon="camera-outline"
          label={l('加照片', '写真を追加', 'Add photos')}
          disabled={busy}
          action={() => void add()}
        />
      )}
    </View>
  )
}
export function FakeHelp() {
  const { lang } = useApp()
  const [open, show] = useState(false)
  return (
    <>
      <Button
        mode="link"
        icon={open ? 'chevron-down' : 'chevron-forward'}
        label={pick(lang)('发现这套是假的怎么办', '虚偽の物件を見つけたら', 'If this listing is fake')}
        action={() => show(!open)}
      />
      {open &&
        fakeHelp(lang).map((x, i) => (
          <Text key={x} style={ui.text}>
            {i + 1}. {x}
          </Text>
        ))}
    </>
  )
}
