import { csvText } from './listingSheet.js'
import { createHash, timingSafeEqual } from 'node:crypto'
import { mkdir, writeFile, readFile, unlink } from 'node:fs/promises'
import path from 'node:path'
import express, { type Request } from 'express'
import sharp from 'sharp'
import type { Asset, FilePurpose } from '@prisma/client'
import { empty, fileInput, uuid } from '@iesora/shared'
import { config } from './config.js'
import { db } from './db.js'
import { allow, check, conflict, fail, found, lock, mac, transaction, type Actor, type Tx } from './core.js'
import { route, router } from './http.js'

export interface ObjectStorage {
  put(key: string, data: Buffer): Promise<void>
  read(key: string): Promise<Buffer>
  remove(key: string): Promise<void>
  presignPut?(key: string, mime: string, size: number, ttl: number): Promise<string>
}
const dir = path.resolve(config.UPLOAD_DIR)
const local: ObjectStorage = {
  async put(key, data) {
    await mkdir(dir, { recursive: true, mode: 0o700 })
    await writeFile(path.join(dir, key), data, { mode: 0o600, flag: 'wx' })
  },
  async read(key) {
    return readFile(path.join(dir, key)).catch(() => fail(404, 'not_found', '文件不存在'))
  },
  async remove(key) {
    await unlink(path.join(dir, key)).catch(() => {})
  },
}
export let objects = local
export function useStorage(implementation: ObjectStorage) {
  objects = implementation
}
const urlFor = (req: Request) =>
  config.PUBLIC_API_URL?.replace(/\/$/, '') || req.protocol + '://' + req.get('host') + '/api/v1'
const image = (file: Asset) => file.mime.startsWith('image/')
export const publicUrl = (fileKey: string, w = 1200) => '/api/v1/media/' + fileKey + '/' + w
function signed(req: Request, file: Asset, scope: 'put' | 'read', seconds: number) {
  const expires = Date.now() + seconds * 1000
  const sig = mac(['file', scope, file.id, expires].join('|'))
  return (
    urlFor(req) + '/objects/' + file.id + '?scope=' + scope + '&expires=' + expires + '&signature=' + sig
  )
}
async function signedRequest(req: Request, scope: 'put' | 'read') {
  const id = uuid.parse(req.params.fileKey)
  const { expires, signature } = req.query
  allow(
    req.query.scope === scope &&
      typeof expires === 'string' &&
      Number(expires) > Date.now() &&
      typeof signature === 'string' &&
      /^[0-9a-f]{64}$/.test(signature),
  )
  const sig = mac(['file', scope, id, expires].join('|'))
  allow(timingSafeEqual(Buffer.from(String(signature)), Buffer.from(sig)))
  return found(await db.asset.findUnique({ where: { id } }))
}
export async function owned(
  tx: Tx,
  ownerId: string,
  keys: string[],
  purpose: FilePurpose,
  imagesOnly = false,
) {
  if (!keys.length) return
  check(new Set(keys).size === keys.length, '附件重复')
  const files = await tx.asset.findMany({ where: { id: { in: keys }, ownerId, purpose, complete: true } })
  allow(files.length === keys.length)
  if (imagesOnly) check(files.every(image), '只允许图片')
  return files
}
export async function canRead(file: Asset, u: Actor) {
  if (file.ownerId === u.id || u.role === 'admin') return true
  const agentId = u.agent?.verifyStatus === 'approved' ? u.agent.id : undefined
  const members = { OR: [{ studentId: u.id }, ...(agentId ? [{ agentId }] : [])] }
  if (file.purpose === 'chat')
    return !!(await db.message.findFirst({ where: { fileKey: file.id, thread: { inquiry: members } } }))
  if (file.purpose === 'contract' || file.purpose === 'evidence') {
    const where = { fileKey: file.id, contract: { application: members } }
    if ((await db.contractFile.findFirst({ where })) || (await db.leasePhoto.findFirst({ where })))
      return true
    if (agentId && (await db.partnerAgreement.findFirst({ where: { fileKey: file.id, agentId } })))
      return true
  }
  return false
}
async function isPublic(file: Asset) {
  if (!image(file) || !file.complete) return false
  if (file.purpose === 'avatar')
    return !!(await db.user.findFirst({ where: { avatarKey: file.id, privacy: true, status: 'active' } }))
  if (file.purpose === 'property')
    return !!(await db.propertyPhoto.findFirst({
      where: {
        OR: [{ fileKey: file.id }, { stagedKey: file.id }],
        property: { status: 'published', agent: { verifyStatus: 'approved' } },
      },
    }))
  return false
}
route(
  'post',
  '/files/presign',
  'login',
  '创建直传地址',
  fileInput,
  async ({ user, input, req }) => {
    if (input.purpose === 'property')
      allow(user.agent?.verifyStatus === 'approved' && user.role === 'agent')
    if (config.STORAGE_DRIVER === 's3' && !objects.presignPut) fail(503, 'storage', '需要配置 S3 适配器')
    const record = await db.asset.create({
      data: { ownerId: user.id, ...input, expiresAt: new Date(Date.now() + 900000) },
    })
    return {
      fileKey: record.id,
      uploadUrl: objects.presignPut
        ? await objects.presignPut(record.id, input.mime, input.size, 900)
        : signed(req, record, 'put', 900),
    }
  },
  'Presigned',
)
router.put(
  '/objects/:fileKey',
  async (req, res, next) => {
    const asset = await signedRequest(req, 'put')
    conflict(!asset.complete && !asset.uploaded && asset.expiresAt > new Date())
    check(req.is(asset.mime), '请使用预签名时指定的类型')
    res.locals.file = asset
    next()
  },
  express.raw({ limit: '10mb', type: () => true }),
  async (req, res) => {
    const asset: Asset = res.locals.file
    check(Buffer.isBuffer(req.body) && req.body.length === asset.size, '文件大小与预签名不符')
    await transaction(async (tx) => {
      const claim = await tx.asset.updateMany({
        where: { id: asset.id, uploaded: false, complete: false },
        data: { uploaded: true },
      })
      conflict(claim.count)
      await objects.put(asset.id, req.body)
    })
    res.json({ ok: true })
  },
)
route(
  'post',
  '/files/:fileKey/complete',
  'login',
  '核验真实文件类型并生成安全预览',
  empty,
  async ({ id, user }) => {
    let cleanup = false
    const result = await transaction(async (tx) => {
      await lock(tx, 'file:' + id)
      const file = found(await tx.asset.findUnique({ where: { id } }))
      allow(file.ownerId === user.id)
      if (!file.complete) {
        conflict(
          (file.uploaded || objects.presignPut) && file.expiresAt > new Date(),
          '上传尚未完成或已过期',
        )
        const data = await objects.read(id)
        check(data.length === file.size)
        if (image(file)) {
          try {
            const meta = await sharp(data, { limitInputPixels: 40_000_000, failOn: 'error' }).metadata()
            check('image/' + meta.format === file.mime && (!meta.pages || meta.pages === 1))
            for (const w of [400, 1200]) {
              const buf = await sharp(data, { limitInputPixels: 40_000_000, failOn: 'error' })
                .rotate()
                .resize({ width: w, height: w, fit: 'inside' })
                .webp({ quality: 84 })
                .toBuffer()
              await objects.put(id + '-' + w + '.webp', buf)
            }
            cleanup = true
          } catch {
            await Promise.all([400, 1200].map((w) => objects.remove(id + '-' + w + '.webp')))
            fail(422, 'invalid_image', '图片类型不匹配或无法解码')
          }
        } else if (file.mime === 'application/pdf')
          check(
            data.subarray(0, 5).toString() === '%PDF-' && data.subarray(-2048).includes('%%EOF'),
            'PDF 文件无效',
          )
        else
          check(
            !data.includes(0) && !csvText(data).includes('\uFFFD'),
            '请上传 UTF-8 或 Shift_JIS 的 CSV 文件',
          )
        await tx.asset.update({
          where: { id },
          data: { complete: true, uploaded: true, sha256: createHash('sha256').update(data).digest('hex') },
        })
      }
      const publicClass = image(file) && (file.purpose === 'avatar' || file.purpose === 'property')
      return {
        fileKey: id,
        ...(publicClass ? { url: publicUrl(id), thumbnailUrl: publicUrl(id, 400) } : {}),
      }
    })
    if (cleanup) await objects.remove(id)
    return result
  },
  'FileReceipt',
)
route(
  'get',
  '/files/:fileKey/url',
  'login',
  '取得 5 分钟临时文件地址',
  empty,
  async ({ id, user, req }) => {
    const file = found(await db.asset.findFirst({ where: { id, complete: true } }))
    allow((await canRead(file, user)) || (await isPublic(file)))
    return { url: signed(req, file, 'read', 300), expiresInSec: 300 }
  },
  'FileUrl',
)
router.get('/objects/:fileKey', async (req, res) => {
  const file = await signedRequest(req, 'read')
  allow(file.complete)
  res.set('Content-Security-Policy', "default-src 'none'; sandbox")
  if (!image(file))
    res.set(
      'Content-Disposition',
      'attachment; filename="document.' + (file.mime === 'text/csv' ? 'csv' : 'pdf') + '"',
    )
  res
    .type(image(file) ? 'image/webp' : file.mime)
    .send(await objects.read(file.id + (image(file) ? '-1200.webp' : '')))
})
router.get('/media/:fileKey/:width', async (req, res) => {
  const id = uuid.parse(req.params.fileKey)
  const file = found(await db.asset.findUnique({ where: { id } }))
  if (!['400', '1200'].includes(req.params.width) || !(await isPublic(file)))
    fail(404, 'not_found', '图片未公开')
  res.type('image/webp').send(await objects.read(id + '-' + req.params.width + '.webp'))
})
