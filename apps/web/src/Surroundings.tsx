import {
  ExternalLink,
  Hospital,
  Moon,
  Pill,
  ShieldCheck,
  ShoppingBasket,
  Store,
  TrendingDown,
  WashingMachine,
  Waves,
} from 'lucide-react'
import {
  floodSource,
  floodText,
  kindText,
  nightText,
  pick,
  placeKinds,
  rentLevel,
  rentLevelText,
  type PlaceKind,
  type Property,
} from '@iesora/shared'
import { Loading, Section, useData, useShell } from './state'

const icons: Record<PlaceKind, typeof Store> = {
  convenience: Store,
  supermarket: ShoppingBasket,
  pharmacy: Pill,
  laundry: WashingMachine,
  hospital: Hospital,
  police: ShieldCheck,
}
/** Daily life, flood depth, the walk home at night and the local rent level. */
export function Surroundings({ p }: { p: Property }) {
  const { lang } = useShell()
  const l = pick(lang)
  const near = useData('around/' + p.id, (api) => api.around(p.id))
  const others = useData('atlas-homes', (api) => api.all<Property>('/properties?mode=all&limit=50'))
  const level = others.data && rentLevel(p, others.data)
  const flood = near.data && floodText(near.data.flood, lang)
  const rent = level && rentLevelText(level, lang)
  if (near.data === null) return null
  return (
    <Section title={l('住在这里', '周辺の暮らし', 'Living here')}>
      {!near.data ? (
        <Loading {...near} />
      ) : (
        <div className="sur">
          <ul className="sur-list">
            {placeKinds.map((kind) => {
              const Icon = icons[kind],
                first = near.data!.places.find((x) => x.kind === kind)
              return (
                <li key={kind}>
                  <Icon size={18} />
                  <span>
                    {kindText(kind, lang)}
                    {first?.name && <small>{first.name}</small>}
                  </span>
                  <b>
                    {first
                      ? l(
                          '走 ' + first.walkMin + ' 分',
                          '徒歩' + first.walkMin + '分',
                          first.walkMin + ' min',
                        )
                      : l('20 分钟内没有', '徒歩圏になし', 'None nearby')}
                  </b>
                </li>
              )
            })}
          </ul>
          <div className="sur-cards">
            <article className={'sur-flood ' + flood!.level}>
              <h3>
                <Waves size={18} />
                {flood!.title}
              </h3>
              <p>{flood!.body}</p>
              <a className="link" href={floodSource} target="_blank" rel="noopener noreferrer">
                {l('官方灾害地图', '重ねるハザードマップ', 'Official hazard map')}
                <ExternalLink size={13} />
              </a>
            </article>
            <article>
              <h3>
                <Moon size={18} />
                {l('晚上回家', '夜の帰り道', 'Getting home at night')}
              </h3>
              {nightText(near.data, lang).map((x) => (
                <p key={x}>{x}</p>
              ))}
            </article>
            {rent && (
              <article>
                <h3>
                  <TrendingDown size={18} />
                  {rent.title}
                </h3>
                <p>{rent.based}</p>
              </article>
            )}
          </div>
          <small className="muted">
            {l(
              '店铺等来自 OpenStreetMap，水深来自国土地理院，步行为估算。',
              '施設：OpenStreetMap、浸水深：国土地理院。徒歩は目安です。',
              'Places: OpenStreetMap. Flood depth: GSI Japan. Walking times are estimates.',
            )}
          </small>
        </div>
      )}
    </Section>
  )
}
