import sharp from 'sharp'
import { atlasArt, uuid, yen, empty } from '@iesora/shared'
import { db } from './db.js'
import { route, router } from './http.js'
import { live } from './properties.js'
import { found } from './core.js'
import { objects } from './files.js'
async function listing(id: string) {
  return found(
    await db.property.findFirst({
      where: { id, ...live },
      select: {
        art: true,
        title: true,
        rent: true,
        mgmtFee: true,
        layout: true,
        photos: { orderBy: { sort: 'asc' }, take: 1, select: { fileKey: true } },
      },
    }),
  )
}
route(
  'get',
  '/properties/:id/share',
  'public',
  '分享标题与图片',
  empty,
  async ({ id }) => {
    const p = await listing(id)
    return {
      title: p.title + ' · ' + yen(p.rent + p.mgmtFee) + ' · 住晴 Iesora',
      image: '/api/v1/properties/' + id + '/share.webp',
    }
  },
  'Share',
)
router.get('/properties/:id/share.webp', async (req, res) => {
  const p = await listing(uuid.parse(req.params.id))
  const raw = p.photos[0]
    ? await objects.read(p.photos[0].fileKey + '-1200.webp')
    : Buffer.from(atlasArt(p).svg)
  const data = await sharp(raw)
    .resize(1200, 630, { fit: p.photos.length ? 'cover' : 'contain', background: '#f0eee8' })
    .webp()
    .toBuffer()
  res.type('image/webp').send(data)
})
