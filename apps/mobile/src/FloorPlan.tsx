import { useEffect, useMemo, useRef, useState } from 'react'
import { PanResponder } from 'react-native'
import {
  addFurniture,
  floorOf,
  furnitureKinds,
  furnitureName,
  furnitureSize,
  pick,
  roomJo,
  roomName,
  roomSqm,
  settle,
  spanOf,
  trouble,
  type Placed,
  type Property,
  type Room,
  type RoomKey,
} from '@iesora/shared'
import { Button, Chip, color, ui, useApp } from './base'
import { saveDevice, useDevice } from './device'
import { Pressable, Text, View } from './native'
import { Picture, useSlides } from './NativeAtlasPhoto'

const none: Placed[] = []
const tint: Partial<Record<RoomKey, string>> = {
  bath: '#dcebef',
  toilet: '#dcebef',
  kitchen: '#f0ece2',
  entrance: '#e6e2d8',
  balcony: '#e4ece4',
}
type Box = Pick<Room, 'x' | 'y' | 'w' | 'h'>
function Piece({
  box,
  scale,
  held,
  bad,
  name,
  hold,
  drag,
  drop,
}: {
  box: object
  scale: number
  held: boolean
  bad: boolean
  name: string
  hold: () => void
  drag: (dx: number, dy: number) => void
  drop: () => void
}) {
  const act = useRef({ hold, drag, drop, scale })
  useEffect(() => {
    act.current = { hold, drag, drop, scale }
  })
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => act.current.hold(),
        onPanResponderMove: (_, { dx, dy }) =>
          act.current.drag(dx / act.current.scale, dy / act.current.scale),
        onPanResponderRelease: () => act.current.drop(),
        onPanResponderTerminate: () => act.current.drop(),
      }),
    [],
  )
  return (
    <View
      {...pan.panHandlers}
      accessible
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ selected: held }}
      style={[
        box,
        {
          position: 'absolute',
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: held ? 2.5 : 1.5,
          borderColor: bad ? '#b03a1c' : held ? '#10685e' : '#8a6a45',
          borderRadius: 4,
          backgroundColor: bad ? '#f3b7a6' : '#ecd2a8',
          zIndex: held ? 2 : 1,
        },
      ]}
    >
      <Text style={{ fontSize: 10, lineHeight: 12, color: '#4d3820', textAlign: 'center' }}>{name}</Text>
    </View>
  )
}
/** Tap a room for its size and photos, or try out furniture at real scale. */
export function FloorPlan({ p }: { p: Property }) {
  const { lang } = useApp()
  const l = pick(lang)
  const floor = useMemo(() => floorOf(p.layout, p.sizeSqm), [p.layout, p.sizeSqm])
  const [room, choose] = useState<RoomKey>()
  const [at, hold] = useState<number>()
  const [ghost, move] = useState<Placed>()
  const saved = useDevice().rooms[p.id] ?? none
  const list = ghost && at !== undefined ? saved.map((x, i) => (i === at ? ghost : x)) : saved
  const slides = useSlides(p)
  const save = (next: Placed[]) => saveDevice((d) => ({ rooms: { ...d.rooms, [p.id]: next } }))
  const top = floor.balcony.h
  const scale = Math.min(270 / floor.width, 480 / (floor.depth + top))
  const box = (r: Box) => ({
    left: r.x * scale,
    top: (r.y + top) * scale,
    width: r.w * scale,
    height: r.h * scale,
  })
  const held = at === undefined ? undefined : list[at]
  const issue = held && at !== undefined ? trouble(floor, list, at) : undefined
  const shown = [...floor.rooms, floor.balcony].filter((r) => r.key === room)
  const big = (k?: RoomKey) => k === 'main' || k === 'bed' || k === 'living'
  const pictures = p.photos.length
    ? slides.filter((_, i) => !!room && p.photos[i]?.room === room)
    : slides.filter((s) => s.room && big(room))
  return (
    <View style={[ui.box, { gap: 11 }]}>
      <Text style={ui.h3}>{l('房间怎么摆', '間取りと家具', 'Rooms and furniture')}</Text>
      <Text style={ui.muted}>
        {l(
          '按户型和面积画的参考图，尺寸以现场为准。',
          '間取りと面積から描いた参考図です。寸法は現地で確認してください。',
          'Drawn from the layout and floor area. Measure on site before you buy.',
        )}
      </Text>
      <View
        style={{
          width: floor.width * scale,
          height: (floor.depth + top) * scale,
          alignSelf: 'center',
          backgroundColor: '#fbf5e6',
        }}
      >
        {[floor.balcony, ...floor.rooms].map((r) => (
          <Pressable
            key={r.id}
            accessibilityRole="button"
            accessibilityLabel={roomName(r.key, lang)}
            accessibilityState={{ selected: room === r.key }}
            onPress={() => {
              choose(room === r.key ? undefined : r.key)
              hold(undefined)
            }}
            style={[
              box(r),
              {
                position: 'absolute',
                borderWidth: 1.5,
                borderColor: '#4a6660',
                alignItems: 'center',
                justifyContent: 'flex-end',
                paddingBottom: 5,
                backgroundColor: room === r.key ? '#cfe8e0' : (tint[r.key] ?? '#fbf5e6'),
              },
            ]}
          >
            <Text style={{ fontSize: 12, color: '#3d5550' }}>{roomName(r.key, lang)}</Text>
            {big(r.key) && (
              <Text style={{ fontSize: 11, color: color.muted }}>
                {l(roomJo(r) + ' 叠', roomJo(r) + '畳', roomSqm(r) + ' m²')}
              </Text>
            )}
          </Pressable>
        ))}
        {list.map((q, i) => {
          const [w, h] = spanOf(q)
          const from = saved[i] ?? q
          return (
            <Piece
              key={i}
              scale={scale}
              box={box({ x: q.x, y: q.y, w, h })}
              held={at === i}
              bad={!!trouble(floor, list, i)}
              name={furnitureName(q.kind, lang)}
              hold={() => hold(i)}
              drag={(dx, dy) => move(settle(floor, { ...from, x: from.x + dx, y: from.y + dy }))}
              drop={() => {
                if (ghost) save(saved.map((x, n) => (n === i ? ghost : x)))
                move(undefined)
              }}
            />
          )
        })}
      </View>
      {held && at !== undefined ? (
        <View style={ui.tight}>
          <Text style={ui.label}>
            {furnitureName(held.kind, lang)} ·{' '}
            {furnitureSize[held.kind].map((n) => Math.round(n * 100)).join(' × ')} cm
          </Text>
          <Text style={[ui.text, { color: issue ? '#b03a1c' : color.orange }]}>
            {issue === 'wall'
              ? l('放不下，压到墙了', '壁にかかっています', 'Crosses a wall')
              : issue === 'overlap'
                ? l('和别的家具撞上了', '他の家具と重なっています', 'Overlaps another piece')
                : l('放得下', '置けます', 'It fits')}
          </Text>
          <View style={ui.row}>
            <Button
              mode="soft"
              icon="refresh-outline"
              label={l('转个方向', '回転', 'Turn')}
              action={() =>
                save(saved.map((q, i) => (i === at ? settle(floor, { ...q, turned: !q.turned }) : q)))
              }
            />
            <Button
              mode="soft"
              icon="trash-outline"
              label={l('拿走', '取り除く', 'Remove')}
              action={() => {
                save(saved.filter((_, i) => i !== at))
                hold(undefined)
              }}
            />
          </View>
        </View>
      ) : room ? (
        <View style={ui.tight}>
          <Text style={ui.label}>{roomName(room, lang)}</Text>
          {shown.map((r) => (
            <Text key={r.id} style={ui.text}>
              {l(
                '约 ' + roomSqm(r) + ' m²（' + roomJo(r) + ' 叠）',
                '約' + roomSqm(r) + '㎡（' + roomJo(r) + '畳）',
                'About ' + roomSqm(r) + ' m² (' + roomJo(r) + ' tatami)',
              )}
              {' · ' + r.w.toFixed(1) + ' × ' + r.h.toFixed(1) + ' m'}
            </Text>
          ))}
          {pictures.length ? (
            <View style={ui.row}>
              {pictures.map((s, i) => (
                <View key={i} style={{ width: 150, height: 100, borderRadius: 10, overflow: 'hidden' }}>
                  <Picture slide={s} />
                </View>
              ))}
            </View>
          ) : (
            <Text style={ui.muted}>
              {l('这个房间还没有照片', 'この部屋の写真はまだありません', 'No photo of this room yet')}
            </Text>
          )}
        </View>
      ) : (
        <Text style={ui.muted}>
          {l(
            '点房间看面积和照片。加家具后可以拖着摆。',
            '部屋をタップすると広さと写真、家具はドラッグで動かせます。',
            'Tap a room for its size and photos. Drag furniture to move it.',
          )}
        </Text>
      )}
      <Text style={ui.label}>{l('放一件试试', '家具を置く', 'Add furniture')}</Text>
      <View style={ui.row}>
        {furnitureKinds.map((k) => (
          <Chip
            key={k}
            label={furnitureName(k, lang)}
            disabled={saved.length >= 14}
            action={() => {
              save([...saved, addFurniture(floor, saved, k)])
              hold(saved.length)
            }}
          />
        ))}
      </View>
      {saved.length > 0 && (
        <Button
          mode="link"
          label={l('全部清空', 'すべて消す', 'Clear all')}
          action={() => {
            save([])
            hold(undefined)
          }}
        />
      )}
    </View>
  )
}
