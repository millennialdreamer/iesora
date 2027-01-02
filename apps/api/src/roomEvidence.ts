import sharp from 'sharp'
import { inspectBalcony, inspectPlan, inspectRoom, type Evidence } from '@iesora/shared'
import { objects } from './files.js'

const cache = new Map<string, Promise<Evidence | undefined>>()
type Source = { fileKey: string; kind: string; room?: string | null }
type Field = keyof Evidence
function analyse(source: Source, part: Field) {
  const key = part + '/' + source.fileKey
  const prior = cache.get(key)
  if (prior) return prior
  // Called after listingFor checked access. These immutable previews were re-encoded and stripped on upload.
  const job = (async (): Promise<Evidence | undefined> => {
    const bytes = await objects.read(source.fileKey + '-400.webp')
    const { data, info } = await sharp(bytes, { limitInputPixels: 400 * 400 })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const r = { width: info.width, height: info.height, data }
    if (part === 'plan') {
      const plan = inspectPlan(r)
      return plan ? { plan } : undefined
    }
    if (part === 'balcony') return { balcony: inspectBalcony(r) }
    const finish = inspectRoom(r)
    if (!finish) return
    if (part === 'living' || part === 'bed') finish.zone = part
    return { [part]: finish }
  })().catch(() => {
    cache.delete(key)
    return undefined
  })
  if (cache.size >= 128) cache.delete(cache.keys().next().value!)
  cache.set(key, job)
  return job
}
export async function roomEvidence(photos: Source[]) {
  const chosen = new Map<Field, Source>()
  for (const p of photos) {
    const part =
      p.kind === 'floorplan'
        ? 'plan'
        : p.kind !== 'photo'
          ? null
          : p.room === 'bed' ||
              p.room === 'living' ||
              p.room === 'balcony' ||
              p.room === 'bath' ||
              p.room === 'kitchen'
            ? p.room
            : !p.room || p.room === 'main'
              ? 'room'
              : null
    if (!part || chosen.has(part)) continue
    chosen.set(part, p)
  }
  const data: Evidence = {}
  // Limit a cold listing to two concurrent decodes.
  const tasks = [...chosen]
  for (let i = 0; i < tasks.length; i += 2) {
    const results = await Promise.all(tasks.slice(i, i + 2).map(([k, p]) => analyse(p, k)))
    for (const result of results) if (result) Object.assign(data, result)
  }
  return Object.keys(data).length ? data : undefined
}
