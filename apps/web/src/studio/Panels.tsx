import { useState, type ReactNode } from 'react'
import {
  ChevronRight,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Cloud,
  CloudRain,
  Copy,
  LampDesk,
  Lightbulb,
  Plus,
  RotateCw,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react'
import {
  cable,
  clash,
  clockJp,
  curtainTypes,
  defaultCurtain,
  dimensions,
  elevation,
  isLamp,
  isPrint,
  leadMetres,
  lightHours,
  metres,
  occupiable,
  palette,
  pick,
  pieceName,
  roomLabel,
  sizeLabel,
  sizes,
  solidRuns,
  type Apartment,
  type Drapes,
  type Lang,
  type Piece,
  type PieceKind,
  type StudioState,
} from '@iesora/shared'
import type { Focus } from './engine'
import { Miniature } from './Miniature'

export type Preset = 'dawn' | 'dusk' | 'rain' | 'day'
export type Tab = 'scene' | 'items' | 'light' | 'measure'
export type PanelProps = {
  a: Apartment
  s: StudioState
  lang: Lang
  focus?: Focus
  reference?: string
  compare: () => void
  paired: boolean
  tab: Tab
  open: (v: Tab) => void
  select: (f?: Focus) => void
  patch: (v: Partial<StudioState>, field?: string) => void
  add: (k: PieceKind, size?: number) => void
  edit: (v: Piece, field?: string) => void
  remove: (id: number) => void
  preview: (v: Preset, close?: boolean) => void
  draw: (ids: number[], v: Partial<Drapes>, animate: boolean) => void
  balconyPhoto: boolean
  importFile: (file: File, kind: 'plan' | 'room' | 'balcony') => void
  restore: (mode: 'default' | 'empty' | 'original') => void
}

export function Swatches({
  current,
  set,
  lang,
}: {
  current: number
  set: (n: number) => void
  lang: Lang
}) {
  return (
    <div className="st-swatches">
      {palette.map((c, i) => (
        <button
          key={i}
          type="button"
          aria-label={pick(lang)('配色', '色', 'Color') + ' ' + (i + 1)}
          aria-pressed={i === current}
          style={{ background: c }}
          onClick={() => set(i)}
        >
          {i === current && <Check size={16} />}
        </button>
      ))}
    </div>
  )
}
function LightOptions({
  on,
  kelvin,
  power,
  adjust,
  lang,
}: {
  on: boolean
  kelvin: number
  power: number
  adjust: (v: { kelvin?: number; power?: number }) => void
  lang: Lang
}) {
  const l = pick(lang)
  return (
    <div className="st-dimmer" data-off={!on}>
      <div className="st-segment">
        {[2700, 4000, 5000, 6500].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={kelvin === n || (n === 2700 && kelvin === 3000)}
            onClick={() => adjust({ kelvin: n })}
          >
            <i
              style={{
                background:
                  n === 2700 ? '#ffd296' : n === 4000 ? '#ffedcd' : n === 5000 ? '#fffaf0' : '#daeaff',
              }}
            />
            {n} K
          </button>
        ))}
      </div>
      <div className="st-slide">
        <Sun size={16} />
        <input
          type="range"
          aria-label={l('亮度', '明るさ', 'Brightness')}
          min="5"
          max="100"
          step="5"
          value={Math.round(power * 100)}
          onChange={(e) => adjust({ power: +e.target.value / 100 })}
        />
        <span>{Math.round(power * 100)}%</span>
      </div>
    </div>
  )
}
function Switch({ title, on, set }: { title: ReactNode; on: boolean; set: (value: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="st-switch" onClick={() => set(!on)}>
      <span>{title}</span>
      <i />
    </button>
  )
}
function LampControl({
  v,
  lang,
  edit,
  index,
}: {
  v: Piece
  index?: number
  lang: Lang
  edit: PanelProps['edit']
}) {
  const on = v.light !== false
  return (
    <div>
      <Switch
        title={
          <>
            <LampDesk size={17} />
            {pieceName(v.kind, lang)} {index}
          </>
        }
        on={on}
        set={(value) => edit({ ...v, light: value })}
      />
      {on && (
        <LightOptions
          lang={lang}
          on={on}
          kelvin={v.kelvin ?? 3000}
          power={v.power ?? 0.85}
          adjust={(opt) => edit({ ...v, ...opt }, 'power' + v.id)}
        />
      )}
    </div>
  )
}
function Receipt({ p }: { p: PanelProps }) {
  const { a, s, lang, importFile, restore } = p
  const l = pick(lang)
  return (
    <details className="st-reference">
      <summary>{l('图纸与估算依据', '間取りの推定方法', 'Plan sources & estimates')}</summary>
      <p>
        {a.source === 'sample'
          ? l(
              '模拟户型按标注面积分区，参考照片用于匹配墙地面、窗型和家具。窗外景观为虚构。',
              '参考写真の内装や窓を反映した想定間取りです。眺望はイメージです。',
              'Simulated plan. Sample photos guide finishes, furniture and windows. Fictional outdoor view.',
            )
          : a.source === 'plan'
            ? l(
                '已按平面图中可识别的直线隔断和标注面积推算。',
                '図面の直線と専有面積から推定。',
                'Estimated from visible partitions and listed area.',
              )
            : l('按面积和户型估算分区。', '広さと間取りから推定。', 'Estimated using area and layout.')}
      </p>
      <p>
        {l(
          '层高、门窗和插座待核实。室内照只提供色调、亮窗和插座候选，遮挡处无法判定。请在看房时复尺。',
          '天井高や窓、コンセントは現地で確認してください。室内写真の色・明るい部分・差込口の候補を参考にします。',
          'Verify heights, walls, openings and outlets on site. Photos give color, bright-window and possible socket clues, not measurements.',
        )}
      </p>
      <div className="st-row st-imports">
        {(['plan', 'room', 'balcony'] as const).map((kind) => (
          <label key={kind} className="st-file">
            <Upload size={15} />
            {kind === 'plan'
              ? l('试用平面图', '図面を試す', 'Try a plan')
              : kind === 'room'
                ? l('试用室内照', '室内写真', 'Try a photo')
                : l('试用阳台照', 'バルコニー', 'Balcony')}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) importFile(file, kind)
                e.target.value = ''
              }}
            />
          </label>
        ))}
      </div>
      <p>
        {l(
          '只在本机解析。清晰、正拍的直线户型图效果最好。试图纸会重新布置，可撤销。',
          '端末内で解析。正面の直線図面を推奨。配置変更は取り消せます。',
          'Processed locally. Use a straight-on plan with clear walls. The new layout can be undone.',
        )}
      </p>
      {s.local && (
        <button className="st-outline" type="button" onClick={() => restore('original')}>
          {l('恢复房源参考', '元の間取りに戻す', 'Restore listing')}
        </button>
      )}
    </details>
  )
}
export function ScenePanel(p: PanelProps) {
  const { s, a, lang, preview, patch } = p
  const l = pick(lang)
  const [close, setClose] = useState(false)
  const rooms = a.rooms.filter((r) => occupiable(r) || r.kind === 'kitchen')
  return (
    <>
      <div className="st-row st-space">
        <h3>{l('换个视角', '視点を選ぶ', 'Room views')}</h3>
        <span>{a.area} m²</span>
      </div>
      <div className="st-scroll">
        {rooms.map((r) => (
          <button
            type="button"
            className="st-pill"
            key={r.id}
            aria-pressed={s.room === r.id && s.mode === 'inside'}
            onClick={() => patch({ room: r.id, mode: 'inside' })}
          >
            {roomLabel(r, lang)}
          </button>
        ))}
        {!!a.balcony && (
          <button
            type="button"
            className="st-pill"
            aria-pressed={s.room === a.rooms.length && s.mode === 'inside'}
            onClick={() => patch({ room: a.rooms.length, mode: 'inside' })}
          >
            {l('阳台', 'バルコニー', 'Balcony')}
          </button>
        )}
      </div>
      {p.reference && (
        <button type="button" className="st-photo" onClick={p.compare} aria-pressed={p.paired}>
          <img alt="" src={p.reference} />
          <span>
            <b>
              {p.paired
                ? l('收起对照', '比較を閉じる', 'Hide comparison')
                : l('对照参考照片', '参考写真と比較', 'Compare with photo')}
            </b>
            <small>
              {p.balconyPhoto
                ? l('阳台 · 栏杆与地面', 'バルコニー・手すりと床', 'Balcony · Rail and floor')
                : roomLabel(a.rooms[a.reference]!, lang) +
                  ' · ' +
                  l('查看窗型与材质', '窓・内装', 'Windows & finishes')}
            </small>
          </span>
          <ChevronRight size={18} />
        </button>
      )}
      <div className="st-row st-space">
        <h3>{l('光影场景', '光のシーン', 'Light scenes')}</h3>
      </div>
      <div className="st-presets">
        <button type="button" className="st-dawn" onClick={() => preview('dawn')}>
          <Sunrise size={20} />
          <span>
            {a.rooms.some((r) => r.kind === 'bed')
              ? l('卧室日出', '寝室の朝', 'Bedroom dawn')
              : l('晨光初现', '朝日', 'Sunrise')}
          </span>
        </button>
        <button type="button" className="st-dusk" onClick={() => preview('dusk', close)}>
          <Sunset size={20} />
          <span>
            {a.rooms.some((r) => r.kind === 'living')
              ? l('客厅日落', '夕暮れのリビング', 'Living at dusk')
              : l('窗边日落', '夕焼け', 'Sunset')}
          </span>
        </button>
        <button type="button" className="st-rain" onClick={() => preview('rain')}>
          <CloudRain size={20} />
          <span>{l('雨夜台灯', '雨夜の灯り', 'Rainy night')}</span>
        </button>
      </div>
      <Switch
        title={l('日落时自动拉帘', '日没時にカーテンを閉じる', 'Close curtains at dusk')}
        on={close}
        set={setClose}
      />
      <p className="st-help">
        {l(
          '日出时敞开窗帘。雨夜只开一盏台灯。',
          '朝はカーテンを開き、雨の夜は卓上ライトだけに。',
          'Dawn opens the curtains. Rain leaves one lamp on.',
        )}
      </p>
      <button type="button" className="st-outline" onClick={() => preview('day')}>
        <Sun size={16} />
        {l('播放全天日照', '一日の日照を再生', 'Play a full day')}
      </button>
      <Receipt p={p} />
    </>
  )
}
export function LightPanel(p: PanelProps) {
  const { s, a, lang, draw, patch, add, edit } = p
  const l = pick(lang)
  const [curtain, id] = useState(-1)
  const lamps = s.items.filter((v) => isLamp(v.kind))
  const glass = a.walls.filter((w) => w.opening?.kind === 'window')
  const active = glass.filter((w) => w.id === curtain || curtain === -1)
  const chosen = active.map((w) => w.id)
  const current = s.curtains[chosen[0] ?? -1] ?? defaultCurtain
  const weatherNames = [l('晴天', '晴れ', 'Sunny'), l('阴天', '曇り', 'Cloudy'), l('雨天', '雨', 'Rain')]
  const ranges = lightHours(a, s.month)
  return (
    <>
      <div className="st-row st-space">
        <h3>{l('自然光', '自然光', 'Daylight')}</h3>
        <select
          aria-label={l('月份', '月', 'Month')}
          value={s.month}
          onChange={(e) => patch({ month: +e.target.value })}
        >
          {Array.from({ length: 12 }, (_, i) => (
            <option value={i + 1} key={i}>
              {lang === 'en'
                ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][i]
                : i + 1 + ' 月'}
            </option>
          ))}
        </select>
      </div>
      <div className="st-segment">
        {(['clear', 'cloud', 'rain'] as const).map((weather, i) => {
          const Icon = [Sun, Cloud, CloudRain][i]!
          return (
            <button
              type="button"
              key={i}
              aria-pressed={s.weather === weather}
              onClick={() => patch({ weather })}
            >
              <Icon size={16} />
              {weatherNames[i]}
            </button>
          )
        })}
      </div>
      <p className="st-help">
        {l('晴天直射约', '晴天の直射', 'Clear sun')}{' '}
        {ranges.map((r) => clockJp(r.start) + '–' + clockJp(r.end)).join(' · ') || l('无', 'なし', 'None')}{' '}
        · {l('每月 21 日，未计邻楼', '各月21日。隣棟を除く', '21st · No neighboring shade')}
      </p>
      <div className="st-line" />
      <Switch
        title={
          <>
            <Lightbulb size={17} />
            {l('顶灯', '天井照明', 'Ceiling light')}
          </>
        }
        on={s.ceiling}
        set={(ceiling) => patch({ ceiling })}
      />
      {s.ceiling && (
        <LightOptions
          lang={lang}
          on
          kelvin={s.kelvin}
          power={s.power}
          adjust={(v) => patch(v, 'ceiling')}
        />
      )}
      {lamps.map((v, i) => (
        <LampControl
          key={v.id}
          v={v}
          index={lamps.length > 1 ? i + 1 : undefined}
          lang={lang}
          edit={edit}
        />
      ))}
      {!lamps.length && (
        <button type="button" className="st-link" onClick={() => add('lamp')}>
          <Plus size={15} />
          {l('添加台灯', '卓上ライトを追加', 'Add lamp')}
        </button>
      )}
      {glass.length > 0 && (
        <>
          <div className="st-line" />
          <div className="st-row st-space">
            <h3>{l('窗帘', 'カーテン', 'Curtains')}</h3>
            <select
              aria-label={l('选择窗户', '窓を選択', 'Select window')}
              value={curtain}
              onChange={(e) => id(+e.target.value)}
            >
              <option value={-1}>{l('全部窗户', 'すべての窓', 'All windows')}</option>
              {glass.map((w, i) => (
                <option key={w.id} value={w.id}>
                  {roomLabel(a.rooms[w.a]!, lang)} {i + 1}
                </option>
              ))}
            </select>
          </div>
          <div className="st-segment">
            {curtainTypes.map((type, i) => (
              <button
                key={type}
                type="button"
                aria-pressed={type === current.type}
                onClick={() => draw(chosen, { type }, false)}
              >
                {
                  [
                    l('棉麻', 'リネン', 'Linen'),
                    l('纱帘', 'レース', 'Sheer'),
                    l('遮光', '遮光', 'Blackout'),
                    l('卷帘', 'ロール', 'Blind'),
                  ][i]
                }
              </button>
            ))}
          </div>
          <div className="st-slide">
            <button type="button" onClick={() => draw(chosen, { cover: 0 }, true)}>
              {l('拉开', '開く', 'Open')}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(current.cover * 100)}
              aria-label={l('窗帘闭合度', '閉め具合', 'Curtain closure')}
              onChange={(e) => draw(chosen, { cover: +e.target.value / 100 }, false)}
            />
            <button type="button" onClick={() => draw(chosen, { cover: 1 }, true)}>
              {l('拉上', '閉める', 'Close')}
            </button>
          </div>
          {current.type !== 'sheer' && (
            <Swatches current={current.color} set={(color) => draw(chosen, { color }, false)} lang={lang} />
          )}
        </>
      )}
    </>
  )
}

const categories: PieceKind[][] = [
  ['bed', 'desk', 'chair', 'sofa', 'table', 'nightstand', 'cabinet', 'shelf'],
  ['fridge', 'washer', 'television', 'lamp', 'standing', 'strip'],
  ['poster', 'art', 'mirror', 'plant', 'rug'],
]
export function ItemsPanel(p: PanelProps) {
  const { lang, s, a, patch, add, edit, remove, focus, select, restore } = p
  const l = pick(lang)
  const [group, choose] = useState(0)
  const v = focus?.what === 'piece' ? s.items.find((v) => v.id === focus.id) : undefined
  if (v) {
    const error = clash(a, s.items, v),
      lead = cable(a, v, s.items)
    const hanging = isPrint(v.kind)
    const size = dimensions(v)
    return (
      <>
        <div className="st-row st-space st-chosen">
          <button type="button" className="st-link" onClick={() => select()}>
            <ArrowLeft size={16} />
            {l('全部物品', '一覧', 'Catalog')}
          </button>
          <button
            type="button"
            className="st-icon"
            aria-label={l('移除物品', '削除', 'Remove item')}
            onClick={() => remove(v.id)}
          >
            <Trash2 size={17} />
          </button>
        </div>
        <div className="st-row">
          <Miniature kind={v.kind} />
          <div>
            <h3>{pieceName(v.kind, lang)}</h3>
            <small>{l('宽 × 深 × 高', '幅 × 奥行 × 高さ', 'Width × depth × height')}</small>
          </div>
        </div>
        <select
          className="st-wide"
          aria-label={l('尺寸', '寸法', 'Dimensions')}
          value={v.size}
          onChange={(e) => edit({ ...v, size: +e.target.value })}
        >
          {sizes[v.kind].map((_, i) => (
            <option key={i} value={i}>
              {sizeLabel(v.kind, i, lang)}
            </option>
          ))}
        </select>
        <div className="st-row st-adjust">
          {!hanging && (
            <button type="button" onClick={() => edit({ ...v, turn: (v.turn + 1) % 4 })}>
              <RotateCw size={16} />
              90°
            </button>
          )}
          <button
            type="button"
            aria-label={l('再放一件', 'もう一つ置く', 'Place another')}
            onClick={() => add(v.kind, v.size)}
          >
            <Copy size={16} />
          </button>
          {(
            [
              [-1, 0, ArrowLeft],
              [0, -1, ArrowUp],
              [0, 1, ArrowDown],
              [1, 0, ArrowRight],
            ] as const
          ).map(([x, z, Icon], i) => (
            <button
              type="button"
              key={i}
              aria-label={l('微调 5 厘米', '5cm 移動', 'Move 5cm') + ' ' + ['←', '↑', '↓', '→'][i]}
              onClick={() => edit({ ...v, x: v.x + x * 0.05, z: v.z + z * 0.05 })}
            >
              <Icon size={17} />
            </button>
          ))}
        </div>
        {error && (
          <p role="status" className="st-warn">
            {
              {
                high: l('超过层高', '天井より高い', 'Taller than the ceiling'),
                wall: l('跨过了墙面', '壁に重なっています', 'Crosses a wall'),
                door: l('挡住了门口', '出入口を塞いでいます', 'Blocks a doorway'),
                fixture: l('碰到固定设施', '設備に重なっています', 'Overlaps a fixture'),
                overlap: l('和其他家具重叠', '家具に重なっています', 'Overlaps another item'),
              }[error]
            }
          </p>
        )}
        {hanging ? (
          <div className="st-slide">
            <span>{l('挂高', '中心高', 'Center')}</span>
            <input
              type="range"
              min={Math.ceil((size.h / 2 + 0.08) * 100) / 100}
              max={Math.floor((a.height - size.h / 2 - 0.08) * 100) / 100}
              step={0.01}
              value={v.y}
              aria-label={l('离地高度', '床からの高さ', 'Mounting height')}
              onChange={(e) => edit({ ...v, y: +e.target.value }, 'height')}
            />
            <span>{metres(v.y ?? 1.42)}</span>
          </div>
        ) : null}
        <p className="st-help">
          {hanging
            ? l(
                '拖近墙面自动挂上。可调中心离地高度。',
                '壁にドラッグして設置。高さも調節できます。',
                'Drag near a wall to hang. Adjust the height above.',
              )
            : l(
                '拖动物品，或用箭头每次微调 5 厘米。',
                'ドラッグか矢印で5 cmずつ移動。',
                'Drag to move or nudge 5 cm with arrows.',
              )}
        </p>
        <Swatches current={v.finish} set={(finish) => edit({ ...v, finish })} lang={lang} />
        {isLamp(v.kind) && <LampControl v={v} lang={lang} edit={edit} />}
        {v.kind === 'lamp' && (
          <p className="st-help">
            {l('灯座离地', '設置高', 'Base height')} {metres(elevation(v, s.items))} ·{' '}
            {l('拖到桌上自动吸附', '机に自動で載せる', 'Snaps onto a desk')}
          </p>
        )}
        {v.kind === 'strip' && (
          <>
            <div className="st-line" />
            <div className="st-row st-space">
              <Zap size={17} />
              {l('连接插座', 'コンセント', 'Socket')}
              <select
                aria-label={l('连接插座', '接続先', 'Connect to')}
                value={v.outlet ?? lead?.p.id}
                onChange={(e) => edit({ ...v, outlet: +e.target.value })}
              >
                {a.outlets.map((o) => (
                  <option value={o.id} key={o.id}>
                    {o.id + 1} · {roomLabel(a.rooms[o.room]!, lang)}
                  </option>
                ))}
              </select>
            </div>
            {lead ? (
              <p className={lead.cross || lead.length > lead.reach ? 'st-warn' : 'st-help'}>
                {lead.cross
                  ? l('连线穿墙，请换插座。', '配線が壁を通過します。', 'Cable crosses a wall.')
                  : lead.length > lead.reach
                    ? l('线长不足', '長さが不足', 'Too short')
                    : l('直连距离', '直線の目安', 'Direct route')}{' '}
                {metres(lead.length)} / {leadMetres[v.size]} m
              </p>
            ) : (
              <p>{l('未推定插座', 'コンセント不明', 'No estimated outlets')}</p>
            )}
          </>
        )}
      </>
    )
  }
  const { items } = s
  return (
    <>
      <div className="st-segment">
        {[
          l('家具', '家具', 'Furniture'),
          l('电器', '家電', 'Appliances'),
          l('装饰', '小物', 'Decor'),
          l('已放', '配置済', 'Placed') + ' ' + items.length,
        ].map((text, i) => (
          <button type="button" key={i} aria-pressed={group === i} onClick={() => choose(i)}>
            {text}
          </button>
        ))}
      </div>
      <div className="st-catalog">
        {group === 3
          ? items.map((v, i) => (
              <button type="button" key={v.id} onClick={() => select({ what: 'piece', id: v.id })}>
                <Miniature kind={v.kind} />
                <span>
                  {pieceName(v.kind, lang)} {i + 1}
                </span>
              </button>
            ))
          : categories[group]!.map((k) => (
              <button type="button" key={k} onClick={() => add(k)}>
                <Miniature kind={k} />
                <span>{pieceName(k, lang)}</span>
                <Plus size={14} />
              </button>
            ))}
      </div>
      <p className="st-help">
        {l(
          '日本常见尺寸示例，放入后可换规格。',
          '日本のサイズ例。配置後に変更できます。',
          'Typical sizes in Japan. Change size after placing.',
        )}
      </p>
      <div className="st-row">
        <button type="button" className="st-outline" onClick={() => restore('default')}>
          {l('参考布置', '配置例', 'Furnish')}
        </button>
        <button
          type="button"
          className="st-outline"
          disabled={!items.length}
          onClick={() => restore('empty')}
        >
          {l('清空家具', '家具を外す', 'Clear')}
        </button>
      </div>
      <Switch
        title={l('标出插座', 'コンセント表示', 'Show sockets')}
        on={s.showSockets}
        set={(showSockets) => patch({ showSockets })}
      />
    </>
  )
}

export function MeasurePanel(p: PanelProps) {
  const { a, s, select, focus, patch, lang } = p
  const l = pick(lang)
  const room = a.rooms[s.room] ?? a.rooms[0]!
  const active = focus?.what === 'wall' ? a.walls[focus.id] : undefined
  const corner = focus?.what === 'corner' ? a.fixtures[focus.id] : undefined
  const socket = focus?.what === 'outlet' ? a.outlets[focus.id] : undefined
  const relevant = a.walls.filter((w) => w.a === room.id || w.b === room.id)
  return (
    <>
      <div className="st-row st-space">
        <h3>{l('模拟尺寸', '推定寸法', 'Estimated sizes')}</h3>
        <select
          aria-label={l('分区', '部屋', 'Room')}
          value={room.id}
          onChange={(e) => {
            select()
            patch({ room: +e.target.value })
          }}
        >
          {a.rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {roomLabel(r, lang)}
            </option>
          ))}
        </select>
      </div>
      <div className="st-stats">
        {[l('宽', '幅', 'Width'), l('进深', '奥行', 'Depth'), l('层高', '天井高', 'Height')].map((t, i) => (
          <div key={t}>
            <small>{t}</small>
            <strong>{metres([room.w, room.d, a.height][i]!)}</strong>
          </div>
        ))}
      </div>
      {!!a.balcony && (
        <button
          className="st-link st-row st-space"
          onClick={() => patch({ mode: 'inside', room: a.rooms.length })}
        >
          {l('阳台', 'バルコニー', 'Balcony')} · {metres(a.width)} × {metres(a.balcony)}
          <ChevronRight size={16} />
        </button>
      )}
      {active && (
        <div className="st-info">
          <b>
            {l('墙面', '壁', 'Wall')} {active.id + 1} · {metres(active.hi - active.lo)} × {metres(a.height)}
          </b>
          {active.opening && (
            <>
              <p>
                {active.opening.kind === 'window'
                  ? l('窗宽 × 高', '窓 幅 × 高さ', 'Window W × H')
                  : l('开口宽 × 高', '開口 幅 × 高さ', 'Opening W × H')}{' '}
                {metres(active.opening.span)} × {metres(active.opening.top - active.opening.sill)}
              </p>
              <p>
                {l('两侧墙段', '左右の壁', 'Side lengths')}{' '}
                {solidRuns(active)
                  .map(([a, b]) => metres(b - a))
                  .join(' / ')}
              </p>
              {active.opening.sill > 0 && (
                <p>
                  {l('窗台离地', '窓台の高さ', 'Sill height')} {metres(active.opening.sill)}
                </p>
              )}
            </>
          )}
        </div>
      )}
      {corner && (
        <div className="st-info">
          <b>{l('柱角宽 × 深 × 高', '柱の幅 × 奥行 × 高さ', 'Column W × D × H')}</b>
          <p>{[corner.w, corner.d, corner.h].map(metres).join(' × ')}</p>
        </div>
      )}
      {socket && (
        <div className="st-info">
          <b>
            {l('插座', 'コンセント', 'Socket')} {socket.id + 1} ·{' '}
            {socket.source === 'estimate'
              ? l('模拟位置', '推定位置', 'Estimated')
              : l('图中候选', '画像候補', 'Image candidate')}
          </b>
          <p>
            {l('离地约', '高さ約', 'Height')} {metres(socket.y)} · {roomLabel(a.rooms[socket.room]!, lang)}
          </p>
          <button type="button" className="st-link" onClick={() => p.add('strip')}>
            {l('连接插线板', 'タップを接続', 'Connect strip')}
            <ChevronRight size={15} />
          </button>
        </div>
      )}
      <Switch
        title={l('显示墙长和层高', '寸法を表示', 'Wall labels')}
        on={s.showSizes}
        set={(showSizes) => patch({ showSizes })}
      />
      <Switch
        title={l('标出插座', 'コンセント表示', 'Show sockets')}
        on={s.showSockets}
        set={(showSockets) => patch({ showSockets })}
      />
      {s.mode !== 'plan' && (
        <button type="button" className="st-outline" onClick={() => patch({ mode: 'plan' })}>
          {l('在平面图量两点', '間取り図で2点間を測る', 'Measure on the plan')}
        </button>
      )}
      <div className="st-details">
        {relevant.map((w) => (
          <button
            type="button"
            key={w.id}
            aria-pressed={active?.id === w.id}
            onClick={() => select({ what: 'wall', id: w.id })}
          >
            <span>
              {l('墙', '壁', 'Wall')} {w.id + 1} ·{' '}
              {w.opening?.kind === 'window'
                ? l('窗', '窓', 'Window')
                : w.opening
                  ? l('门洞', '開口', 'Opening')
                  : l('整面', '全面', 'Solid')}
            </span>
            <b>
              {metres(w.hi - w.lo)} <ChevronRight size={14} />
            </b>
          </button>
        ))}
        {a.fixtures.map(
          (f, id) =>
            f.kind === 'column' && (
              <button type="button" key={'c' + id} onClick={() => select({ what: 'corner', id })}>
                <span>{l('柱角', '柱', 'Column')}</span>
                <b>
                  {metres(f.w)} <ChevronRight size={14} />
                </b>
              </button>
            ),
        )}
        {a.outlets.map((o) => (
          <button type="button" key={'p' + o.id} onClick={() => select({ what: 'outlet', id: o.id })}>
            <span>
              {l('插座', 'コンセント', 'Socket')} {o.id + 1} · {roomLabel(a.rooms[o.room]!, lang)}
            </span>
            <b>
              ↕ {metres(o.y)} <ChevronRight size={14} />
            </b>
          </button>
        ))}
      </div>
      <Receipt p={p} />
    </>
  )
}
