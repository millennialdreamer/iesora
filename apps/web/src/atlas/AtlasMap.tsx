import { useEffect, useRef, useState } from 'react'
import { Crosshair, Maximize, Minimize, Minus, Plus, Search, X, RefreshCw } from 'lucide-react'
import L from 'leaflet'
import { walkRadiusMeters, type AtlasFrame, type AtlasEvent } from '@iesora/shared'
import { useStreetMap } from './useStreetMap'
import { AtlasPins } from './AtlasPins'
import './atlas-map.css'

type Props = { frame: AtlasFrame; emit: (event: AtlasEvent) => void; detail?: boolean }
export default function AtlasMap({ frame, emit, detail = frame.detail === true }: Props) {
  const { view, node, area, status, reset, zoom, retry, explore } = useStreetMap(
    frame,
    detail && !frame.expanded,
  )
  const [rings, toggleRings] = useState(false)
  const center = frame.school
  const map = view?.map
  useEffect(() => {
    if (!map || !center || !rings) return
    const group = L.layerGroup().addTo(map)
    for (const min of [20, 10])
      L.circle([center.lat, center.lng], {
        radius: walkRadiusMeters(min),
        interactive: false,
        weight: 2,
        opacity: 0.84,
        color: min === 20 ? '#256485' : '#0b695a',
        fillColor: min === 20 ? '#397b9c' : '#128c71',
        fillOpacity: min === 20 ? 0.07 : 0.13,
        dashArray: min === 20 ? '6 5' : undefined,
      }).addTo(group)
    return () => {
      group.remove()
    }
  }, [map, center?.lat, center?.lng, rings])
  const zh = frame.lang === 'zh',
    ja = frame.lang === 'ja'
  const msg = (cn: string, jp: string, en: string) => (zh ? cn : ja ? jp : en)
  const walking = msg('校园步行圈', '徒歩圏', 'Walk radius')
  const small = (view?.size.x ?? 390) < 560
  const compact = (view?.size.y ?? 500) < 320
  const prompt = !detail && !!(area || frame.bounds)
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
        (small ? ' small-map' : '') +
        (compact ? ' compact-map' : '') +
        ((view?.size.x ?? 840) < 880 ? ' am-mid' : '') +
        (frame.expanded ? ' am-expanded' : '') +
        (status !== 'tiles' ? ' grid-map' : '')
      }
      data-layer={status}
    >
      <div ref={node} className="am-base" role="region" aria-label={region} />
      {view && (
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
            aria-pressed={frame.mode === 'monthly'}
            onClick={() => emit({ action: 'mode', mode: 'monthly' })}
          >
            {msg('月支出', '月額', 'Monthly')}
          </button>
          <button
            type="button"
            aria-pressed={frame.mode === 'initial'}
            onClick={() => emit({ action: 'mode', mode: 'initial' })}
          >
            {msg('入住费用', '初期費用', 'Move-in')}
          </button>
        </div>
      )}
      {center && (detail || (view?.size.x ?? 390) > 314) && (
        <button
          type="button"
          aria-label={walking}
          title={msg(
            '估算步行 10 分钟和 20 分钟可达范围',
            '徒歩10分・20分の範囲の目安',
            'Estimated 10 and 20 minute walking radii',
          )}
          onClick={() => toggleRings(!rings)}
          aria-pressed={rings}
          className={'am-rings' + (detail ? ' only' : '')}
        >
          {rings ? (
            <>
              <i />
              10 <i />
              20 {msg('分', '分', 'min')}
            </>
          ) : (
            <>
              <span className="am-orbit" />
              {msg('步行圈', '徒歩圏', 'Walk')}
            </>
          )}
        </button>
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
            {msg(
              '示例位置 · 步行为估算，不作导航',
              '参考位置・徒歩は目安です',
              'Sample pins · Estimated walk only',
            )}
          </span>
        )
      )}
    </div>
  )
}
