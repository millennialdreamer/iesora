import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  Crosshair,
  Layers,
  Maximize,
  Minimize,
  Minus,
  PencilLine,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import { type AtlasFrame, type AtlasEvent } from '@iesora/shared'
import { DrawArea, floodBands, reachBands, useFlood, usePolygon, useReach, useWalkRings } from './MapLayers'
import { useStreetMap } from './useStreetMap'
import { ExplorePins } from './ExplorePins'
import { AtlasPins } from './AtlasPins'
import './atlas-map.css'

type Props = { frame: AtlasFrame; emit: (event: AtlasEvent) => void; detail?: boolean }
export default function AtlasMap({ frame, emit, detail = frame.detail === true }: Props) {
  const { view, node, area, status, reset, zoom, retry, explore, focus } = useStreetMap(
    frame,
    detail && !frame.expanded,
  )
  const [on, setOn] = useState({ rings: false, reach: false, flood: false })
  const [menu, setMenu] = useState(false)
  const [drawing, draw] = useState(false)
  const center = frame.school
  const map = view?.map
  useWalkRings(map, center, on.rings)
  useReach(map, center, on.reach)
  useFlood(map, on.flood)
  usePolygon(map, frame.poly)
  const shops = !!frame.places
  const finish = useCallback(
    (poly?: { lat: number; lng: number }[]) => {
      draw(false)
      if (poly) emit({ action: 'draw', poly })
    },
    [emit],
  )
  const zh = frame.lang === 'zh',
    ja = frame.lang === 'ja'
  const msg = (cn: string, jp: string, en: string) => (zh ? cn : ja ? jp : en)
  const layers = [
    ...(center
      ? [
          {
            key: 'reach',
            on: on.reach,
            name: msg(
              '15、30、45 分钟能到学校的范围',
              '学校まで15・30・45分の範囲',
              '15, 30 and 45 min to campus',
            ),
            flip: () => setOn((v) => ({ ...v, reach: !v.reach })),
          },
          {
            key: 'rings',
            on: on.rings,
            name: msg('校园步行圈', '徒歩圏', 'Walk radius'),
            flip: () => setOn((v) => ({ ...v, rings: !v.rings })),
          },
        ]
      : []),
    {
      key: 'shops',
      on: shops,
      name: msg(
        '选中这套周边的店、医院、派出所',
        '選択中の物件の周辺施設',
        'Shops and services near this home',
      ),
      flip: () => {
        const home = frame.homes.find((h) => h.id === frame.selected)
        if (!shops && home) focus(home)
        emit({ action: 'places', on: !shops })
      },
    },
    {
      key: 'flood',
      on: on.flood,
      name: msg('官方水灾地图', '洪水ハザードマップ', 'Official flood map'),
      flip: () => setOn((v) => ({ ...v, flood: !v.flood })),
    },
  ]
  const active = layers.filter((x) => x.on).length
  const small = (view?.size.x ?? 390) < 560
  const compact = (view?.size.y ?? 500) < 320
  const prompt = !detail && !drawing && !!(area || frame.bounds || frame.poly)
  const [retrying, setRetry] = useState(false)
  const timer = useRef<number>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const refresh = () => {
    clearTimeout(timer.current)
    setRetry(true)
    retry()
    timer.current = window.setTimeout(() => setRetry(false), 1500)
  }
  const expandText = frame.expanded
    ? msg('退出全图', '全画面を終了', 'Exit full map')
    : msg('展开地图', '全画面表示', 'Expand map')
  const recenter = msg('回到房源范围', '物件をすべて表示', 'Fit results')
  const search = msg('搜索此区域', 'このエリアで検索', 'Search this area')
  const clear = msg('清除区域', 'エリアを解除', 'Clear area')
  const region = msg('房源地图', '物件マップ', 'Property map')
  const zoomIn = msg('放大', '拡大', 'Zoom in'),
    zoomOut = msg('缩小', '縮小', 'Zoom out')
  return (
    <div
      lang={frame.lang}
      className={
        'atlas-map' +
        (frame.explore ? ' xp-map' : '') +
        (small ? ' small-map' : '') +
        (compact ? ' compact-map' : '') +
        ((view?.size.x ?? 840) < 880 ? ' am-mid' : '') +
        (frame.expanded ? ' am-expanded' : '') +
        (status !== 'tiles' ? ' grid-map' : '') +
        (frame.dark ? ' dark-map' : '')
      }
      data-layer={status}
    >
      <div ref={node} className="am-base" role="region" aria-label={region} />
      {view && frame.explore && <ExplorePins view={view} frame={frame} emit={emit} />}
      {view && !frame.explore && (
        <AtlasPins
          frame={frame}
          view={view}
          detail={detail}
          select={(id) => emit({ action: 'select', id })}
          explore={explore}
          areaPrompt={prompt}
        />
      )}
      {!detail && (
        <div className="am-toggle">
          <button
            type="button"
            aria-pressed={!frame.spotlight && frame.mode === 'monthly'}
            onClick={() => emit({ action: 'mode', mode: 'monthly' })}
          >
            {msg('月支出', '月額', 'Monthly')}
          </button>
          <button
            type="button"
            aria-pressed={!frame.spotlight && frame.mode === 'initial'}
            onClick={() => emit({ action: 'mode', mode: 'initial' })}
          >
            {msg('入住费用', '初期費用', 'Move-in')}
          </button>
          {frame.explore && (
            <button
              type="button"
              className="xp-custom"
              aria-pressed={!!frame.spotlight}
              aria-label={msg('自定义高亮', 'カスタム表示', 'Custom highlight')}
              aria-haspopup="dialog"
              title={frame.spotlight}
              aria-description={frame.spotlight}
              onClick={() => {
                const pos = view?.map.getCenter()
                emit({
                  action: 'custom',
                  camera:
                    pos && view ? { lat: pos.lat, lng: pos.lng, zoom: view.map.getZoom() } : undefined,
                })
              }}
            >
              <span>{frame.spotlight || msg('自定义', 'カスタム', 'Custom')}</span>
              <ChevronDown size={14} />
            </button>
          )}
        </div>
      )}
      <div className={'am-extra' + (detail ? ' only' : '')}>
        <button type="button" aria-expanded={menu} aria-haspopup="true" onClick={() => setMenu(!menu)}>
          <Layers size={16} />
          {msg('图层', 'レイヤー', 'Layers')}
          {active > 0 && <i>{active}</i>}
        </button>
        {!detail && (
          <button type="button" aria-pressed={drawing} onClick={() => draw(!drawing)}>
            <PencilLine size={16} />
            {msg('画圈', '囲む', 'Draw')}
          </button>
        )}
      </div>
      {menu && (
        <>
          <div className="am-menu-back" onClick={() => setMenu(false)} />
          <div
            className={'am-menu' + (detail ? ' only' : '')}
            role="group"
            aria-label={msg('图层', 'レイヤー', 'Layers')}
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return
              e.stopPropagation()
              setMenu(false)
            }}
          >
            {layers.map((x) => (
              <button type="button" key={x.key} aria-pressed={x.on} onClick={x.flip}>
                <i>{x.on && <Check size={13} />}</i>
                {x.name}
              </button>
            ))}
          </div>
        </>
      )}
      {drawing && map && (
        <DrawArea
          map={map}
          done={finish}
          hint={msg(
            '在地图上画一圈，只看圈里的房',
            '地図を囲むと、その中の物件だけ表示します',
            'Draw around an area to see homes inside',
          )}
        />
      )}
      <button
        className="am-expand"
        type="button"
        title={expandText}
        aria-label={expandText}
        onClick={() => emit({ action: 'expand' })}
      >
        {frame.expanded ? <Minimize /> : <Maximize />}
      </button>
      {prompt && (
        <div className="am-area">
          {area && (
            <button type="button" onClick={() => emit({ action: 'area', bounds: area })}>
              <Search size={15} />
              {search}
            </button>
          )}
          {frame.poly && (
            <button type="button" onClick={() => emit({ action: 'draw' })}>
              <X size={16} />
              {msg('清除画圈', '囲みを解除', 'Clear drawing')}
            </button>
          )}
          {frame.bounds && (
            <button type="button" title={clear} aria-label={clear} onClick={() => emit({ action: 'area' })}>
              <X size={16} />
              {!area && clear}
            </button>
          )}
        </div>
      )}
      <div className="am-tools">
        <button type="button" className="am-reset" aria-label={recenter} title={recenter} onClick={reset}>
          <Crosshair />
        </button>
        <div className="am-zooms">
          <button
            type="button"
            aria-label={zoomIn}
            title={zoomIn}
            onClick={() => zoom(1)}
            disabled={view?.map.getZoom() === 19}
          >
            <Plus />
          </button>
          <button
            type="button"
            aria-label={zoomOut}
            title={zoomOut}
            onClick={() => zoom(-1)}
            disabled={view?.map.getZoom() === 5}
          >
            <Minus />
          </button>
        </div>
      </div>
      {status === 'error' ? (
        <button type="button" className="am-retry" onClick={refresh} disabled={retrying}>
          <RefreshCw size={13} />
          {msg('街道图未加载 · 重试', '地図を再読込', 'Street tiles unavailable · Retry')}
        </button>
      ) : (
        !detail && (
          <span className="am-note">
            {on.reach && center && (
              <span className="am-legend">
                {[...reachBands].reverse().map((b) => (
                  <span key={b.min}>
                    <i style={{ background: b.color }} />
                    {b.min}
                  </span>
                ))}
                {msg('分内到校', '分で通学', 'min')}
              </span>
            )}
            {on.flood && (
              <span className="am-legend">
                {msg('最深', '最大', 'Max')}
                {floodBands.map((b) => (
                  <span key={b.label}>
                    <i style={{ background: b.color }} />
                    {b.label}
                  </span>
                ))}
              </span>
            )}
            {msg(
              '示例位置 · 时间为估算，不作导航',
              '参考位置・時間は目安です',
              'Sample pins · Estimated times',
            )}
          </span>
        )
      )}
    </div>
  )
}
