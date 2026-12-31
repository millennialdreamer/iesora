import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { Secret } from 'otpauth'
import { calculateItems, jstDate } from '@iesora/shared'
import { db } from '../src/db.js'
import { rows, descriptions } from './rooms.js'

import {
  fixtureDates,
  fixtureFees,
  fixtureTags,
  homePoint,
  moreSchools,
  schools,
  schoolSites,
  stationPoint,
  transport,
} from './places.js'

type Db = Omit<typeof db, '$transaction' | '$connect' | '$disconnect' | '$on' | '$extends' | '$use'>
/** Real campus and station points, fresh demo dates and the wider school list. Safe to run again. */
async function refreshPlaces(tx: Db) {
  for (const [i, row] of rows.entries()) {
    await tx.station.updateMany({ where: { nameJa: transport[i]!.split('|')[0] }, data: stationPoint(i) })
    const dates = fixtureDates(i)
    await tx.property.updateMany({
      where: { title: row[0], addressFull: { contains: '虚构示例' } },
      data: {
        ...homePoint(i),
        art: i + 1,
        availabilityConfirmedAt: dates.availabilityConfirmedAt,
        availableFrom: dates.availableFrom ? new Date(dates.availableFrom) : null,
      },
    })
  }
  for (const [nameZh, [lat, lng, city]] of Object.entries(schoolSites))
    await tx.school.updateMany({ where: { nameZh }, data: { lat, lng, city } })
  for (const [nameZh, nameJa, nameKana, nameEn, aliases, lat, lng, city, type] of moreSchools)
    if (!(await tx.school.findFirst({ where: { nameJa } })))
      await tx.school.create({
        data: {
          nameZh,
          nameJa,
          nameKana,
          nameEn,
          aliases: aliases.split(','),
          lat,
          lng,
          city,
          type,
          prefecture: '東京都',
        },
      })
}
async function main() {
  if (process.env.NODE_ENV === 'production' || process.env.DEMO_AUTH !== 'true')
    throw Error('Local seed disabled.')
  const root = path.resolve(process.env.UPLOAD_DIR || './uploads')
  await mkdir(root, { recursive: true, mode: 0o700 })
  await db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(7139256)`
      if (await tx.setting.findUnique({ where: { key: 'fixtureV1' } })) return refreshPlaces(tx)
      const ids: string[] = []
      for (const [email, nickname, role] of [
        ['student', '小晴', 'student'],
        ['lin', '小林', 'student'],
        ['he', '阿禾', 'student'],
        ['admin', '平台运营', 'admin'],
        ['agent1', '青山', 'agent'],
        ['agent2', '林田', 'agent'],
        ['agent3', '小野', 'agent'],
      ] as const) {
        const u = await tx.user.create({
          data: {
            email: email + '@example.test',
            nickname,
            role,
            onboarded: true,
            birthDate: new Date('2001-04-08'),
            totpSecret: role === 'admin' ? new Secret({ size: 20 }).base32 : null,
          },
        })
        ids.push(u.id)
      }
      const agents: string[] = []
      for (const [i, company] of ['晴桥住研', '青叶房屋', '山手安居'].entries()) {
        const ownerId = ids[i + 4]!,
          fileKey = randomUUID()
        const art = Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="#eef5f0"/><text x="105" y="390" font-size="45" fill="#16504a">IESORA   /   SAMPLE 0' +
            (i + 1) +
            '   /   NOT A LICENCE</text></svg>',
        )
        for (const w of [400, 1200])
          await sharp(art)
            .resize(w)
            .webp()
            .toFile(path.join(root, fileKey + '-' + w + '.webp'))
        await tx.asset.create({
          data: {
            id: fileKey,
            ownerId,
            purpose: 'license',
            mime: 'image/webp',
            size: art.length,
            complete: true,
            uploaded: true,
            expiresAt: new Date(),
          },
        })
        const agent = await tx.agent.create({
          data: {
            userId: ownerId,
            company,
            licenseNo: 'SAMPLE-TK-00' + (i + 1),
            verifyStatus: 'approved',
            representative: ['青山', '林田', '小野'][i]!,
            phone: '+8100000000' + i,
            licenseFileKey: fileKey,
            creditScore: 62,
            dealCount: 1,
          },
        })
        agents.push(agent.id)
      }
      const campus = new Map<string, string>()
      const homes: string[] = []
      const start = Date.now()
      for (const [
        i,
        [title, area, school, nameZh, , , walkMin, sizeSqm, layout, rent, mgmtFee, builtYear],
      ] of rows.entries()) {
        const [nameJa, nameKana, alias, line] = transport[i]!.split('|') as [string, string, string, string]
        const station = await tx.station.create({
          data: {
            nameJa,
            nameKana,
            nameZh,
            aliases: [alias],
            lines: [line],
            ...stationPoint(i),
          },
        })
        const city = area.match(/^.+?[区市]/)?.[0] ?? area
        if (!campus.has(school)) {
          const [ja, kana, en, aliases] = schools[school]!.split('|') as [string, string, string, string]
          const s = await tx.school.create({
            data: {
              nameZh: school,
              nameJa: ja,
              nameKana: kana,
              nameEn: en,
              aliases: aliases.split(','),
              type: 'university',
              prefecture: '東京都',
              lat: schoolSites[school]![0],
              lng: schoolSites[school]![1],
              city: schoolSites[school]![2],
              nearestStationId: station.id,
            },
          })
          campus.set(school, s.id)
        }
        const publishedAt = new Date(start - i * 60000)
        const [ja, zh, en] = descriptions[i % 4]!
        const tags = fixtureTags(i, walkMin)
        const addressPublic = '東京都' + area
        const home = await tx.property.create({
          data: {
            agentId: agents[i % 3]!,
            title,
            prefecture: '東京都',
            city,
            addressPublic,
            addressFull: addressPublic + ' 1-2-3（虚构示例）',
            ...homePoint(i),
            layout,
            sizeSqm,
            firstSchoolId: campus.get(school),
            floor: (i % 7) + 2,
            totalFloors: 10,
            orientation: ['S', 'SE', 'E', 'SW'][i % 4],
            structure: i % 4 === 2 ? 'steel' : 'rc',
            builtYear,
            rent,
            mgmtFee,
            tags,
            description: ja,
            i18nJson: { ja, zh, en },
            art: i + 1,
            status: 'published',
            publishedAt,
            createdAt: publishedAt,
            stations: { create: { stationId: station.id, line, walkMin, sort: 0 } },
          },
        })
        homes.push(home.id)
        const items = fixtureFees(i, rent, mgmtFee)
        await tx.costItem.createMany({
          data: calculateItems(rent, items).map((item) => ({
            ...item,
            ownerType: 'property',
            ownerId: home.id,
          })),
        })
      }
      for (let i = 0; i < 12; i++) {
        const signed = i >= 3 && i <= 5
        const studentId = ids[i === 0 ? 0 : i % 2 ? 1 : 2]!,
          agentId = agents[i % 3]!,
          propertyId = homes[i]!
        const createdAt = new Date(start - (i === 0 ? 8 : (i % 6) + 1) * 86400000)
        const signedAt = signed ? new Date(start - 60000) : null
        const rent = rows[i]![9]
        const { id: threadId } = await tx.thread.create({
          data: {
            createdAt,
            lastMessageAt: createdAt,
            messages: {
              create: {
                senderId: studentId,
                createdAt,
                type: 'text',
                body: i % 2 ? '请问可以从海外申请吗？' : '请问下周末可以看房吗？',
              },
            },
          },
        })
        const q = await tx.inquiry.create({
          data: {
            no: 'Q-' + randomUUID().slice(0, 8).toUpperCase(),
            studentId,
            agentId,
            propertyId,
            threadId,
            createdAt,
            propertySnapshot: { title: rows[i]![0], rent },
            status: signed ? 'signed' : i === 7 ? 'closed' : 'new',
            signedAt,
            signedRent: signed ? rent : null,
            markedSignedAt: signedAt,
            userOutcome: signed ? 'signed' : 'pending',
            userOutcomeAt: signedAt,
            followupDueAt: new Date(+createdAt + 7 * 86400000),
          },
        })
        if (signedAt)
          await tx.serviceFee.create({
            data: {
              agentId,
              inquiryId: q.id,
              monthlyRent: rent,
              rateBp: 0,
              amount: 0,
              month: jstDate(signedAt).slice(0, 7),
            },
          })
      }
      await refreshPlaces(tx)
      await tx.setting.create({ data: { key: 'fixtureV1', value: true } })
    },
    { timeout: 40000 },
  )
  console.log(
    'Listings, agencies, schools, stations, inquiries:',
    await Promise.all([
      db.property.count(),
      db.agent.count(),
      db.school.count(),
      db.station.count(),
      db.inquiry.count(),
    ]),
  )
}
main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
