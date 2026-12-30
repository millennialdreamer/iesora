import 'dotenv/config'
import { writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { db } from '../src/db.js'
try {
  const station = await db.station.findFirstOrThrow({ where: { nameJa: '早稲田' } })
  const dir = new URL('../../../output/', import.meta.url)
  await mkdir(dir, { recursive: true })
  const file = new URL('listings-' + randomUUID().slice(0, 8) + '.csv', dir)
  const sample = {
    title: '海风馆 · 导入示例',
    prefecture: '東京都',
    city: '新宿区',
    addressPublic: '東京都新宿区早稲田町一丁目',
    addressFull: '新宿区早稲田町一丁目 3-4（示例）',
    lat: 35.707,
    lng: 139.718,
    layout: '1K',
    sizeSqm: 23.6,
    floor: 3,
    totalFloors: 5,
    rent: 76000,
    mgmtFee: 4000,
    tags: 'studentOk|noKeyMoney|nearStation',
    description: '架空の物件です。サンプル用。',
    sourceLocale: 'ja',
    stationId: station.id,
    line: station.lines[0],
    walkMin: 5,
    costItems: JSON.stringify([
      { code: 'deposit', months: 1, refundable: true },
      { code: 'keyMoney', months: 0 },
    ]),
  }
  const titles = Object.keys(sample).join(',')
  const data = Object.values(sample)
    .map((x) => '"' + String(x).replaceAll('"', '""') + '"')
    .join(',')
  await writeFile(file, '\uFEFF' + titles + '\r\n' + data + '\r\n', { flag: 'wx' })
  console.log(fileURLToPath(file))
} finally {
  await db.$disconnect()
}
