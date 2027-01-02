import { useMemo, useState } from 'react'
import {
  createStudioPacket,
  mainReference,
  metres,
  pick,
  planDrawing,
  readStudio,
  roomLabel,
  studioKey,
  studioModel,
  type Property,
  type Apartment,
  type StudioPacket,
  type StudioState,
} from '@iesora/shared'
import { Button, Chip, ui, useApp } from './base'
import { Pressable, ScrollView, Text, View, useSkin } from './native'
import { Drawing } from './looks/parts'
import { StudioBridge } from './StudioBridge'
import { saveRoom, useDevice } from './device'
import { demo } from './session'

export function useRoomEditor(p: Property) {
  const { user, toggle, favorites, lang, api } = useApp()
  const { dark } = useSkin()
  const l = pick(lang),
    data = useDevice()
  const key = studioKey(p.id, user?.id)
  const raw = data.studios?.[key]
  const saved = useMemo(() => readStudio(p, raw), [p, raw])
  const model = useMemo(() => studioModel(p, saved?.local), [p, saved])
  const canFavorite = demo || user?.role === 'student'
  const [packet, set] = useState<StudioPacket>()
  const open = (hour?: number, month?: number) =>
    set(
      createStudioPacket(
        p,
        lang,
        dark,
        saved,
        data.rooms[p.id],
        canFavorite,
        typeof hour === 'number' && typeof month === 'number' ? { hour, month } : undefined,
      ),
    )
  const save = async (s: StudioState) => {
    if (!saveRoom(key, s)) return 'failed' as const
    if (!canFavorite) return 'local' as const
    if (!favorites.has(p.id) && !(await toggle(p))) return 'local' as const
    return 'saved' as const
  }
  const path = p.photos[mainReference(p, model)]?.thumbnailUrl
  const reference =
    !demo && path && /^\/api\/v1\/media\/[a-f0-9-]{36}\/400$/.test(path) ? api.asset(path) : undefined
  const modal =
    packet && packet.home.id === p.id ? (
      <StudioBridge reference={reference} packet={packet} close={() => set(undefined)} save={save} />
    ) : null
  const entry = (
    <Button
      icon="cube-outline"
      wide
      mode="soft"
      label={
        saved
          ? l('继续我的布置', '配置を続ける', 'Resume layout')
          : l('3D 看房与布置', '3Dで内見・配置', '3D tour & furniture')
      }
      action={() => open()}
    />
  )
  return { open, model, modal, entry }
}

export function FloorPlan({
  p,
  model,
  open,
  photo,
}: {
  p: Property
  model: Apartment
  open: () => void
  photo: (i: number) => void
}) {
  const { lang } = useApp()
  const { dark } = useSkin()
  const l = pick(lang)
  const [selected, pickRoom] = useState(0)
  const room = model.rooms[selected] ?? model.rooms[0]!
  const svg = useMemo(
    () => planDrawing(model, { lang, night: dark, selectedRoom: room.id }),
    [model, lang, dark, room.id],
  )
  return (
    <View style={ui.box}>
      <Text accessibilityRole="header" style={ui.h2}>
        {l('房间怎么摆', '間取りと家具', 'Rooms & furniture')}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={l('打开 3D 房间', '3Dの部屋を開く', 'Open in 3D')}
        onPress={open}
      >
        <Drawing xml={svg} style={{ width: '100%', aspectRatio: 1, maxWidth: 430, alignSelf: 'center' }} />
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
        {model.rooms.map((r) => (
          <Chip
            key={r.id}
            selected={r.id === room.id}
            label={roomLabel(r, lang)}
            action={() => pickRoom(r.id)}
          />
        ))}
      </ScrollView>
      <Text style={ui.h3}>
        {roomLabel(room, lang)} · {(room.w * room.d).toFixed(1)} m²
      </Text>
      <Text style={ui.text}>
        {metres(room.w)} × {metres(room.d)} · {l('层高', '天井高', 'Height')} {metres(model.height)}
      </Text>
      <Text style={ui.muted}>
        {l(
          '按本套房源估算，尺寸与插座需现场确认。',
          '推定値です。寸法とコンセントは現地でご確認ください。',
          'Estimated. Verify sizes & outlets on site.',
        )}
      </Text>
      {p.photos.map((v, i) =>
        v.room === (room.kind === 'wc' ? 'toilet' : room.kind) ? (
          <Button
            mode="link"
            key={v.fileKey}
            action={() => photo(i)}
            label={roomLabel(room, lang) + ' · ' + l('看照片', '写真を見る', 'Photo') + ' ' + (i + 1)}
          />
        ) : null,
      )}
      <Button
        icon="cube-outline"
        label={l('进入 3D 布置', '3Dで家具を配置', 'Furnish in 3D')}
        wide
        action={open}
      />
    </View>
  )
}
