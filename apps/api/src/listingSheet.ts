import type { CostInput } from '@iesora/shared'
import { db } from './db.js'
import { check } from './core.js'

// The sheet agents fill in: Japanese headings, station names and plain amounts. No IDs, no JSON.
const fields: Record<string, string> = {
  物件名: 'title',
  都道府県: 'prefecture',
  市区町村: 'city',
  '公開住所（町丁目まで）': 'addressPublic',
  '詳細住所（非公開）': 'addressFull',
  緯度: 'lat',
  経度: 'lng',
  間取り: 'layout',
  '専有面積（㎡）': 'sizeSqm',
  階: 'floor',
  総階数: 'totalFloors',
  築年: 'builtYear',
  '賃料（円）': 'rent',
  '管理費（円）': 'mgmtFee',
  '入居可能日（YYYY-MM-DD）': 'availableFrom',
  物件説明: 'description',
}
const marks: Record<string, string> = {
  外国籍可: 'foreignerOk',
  留学生可: 'studentOk',
  保証人不要: 'noGuarantor',
  海外から審査可: 'overseasScreening',
  ネット無料: 'freeInternet',
  家具付き: 'furnished',
}
const costs: Record<string, Partial<CostInput> & { code: CostInput['code']; by: 'months' | 'amount' }> = {
  '敷金（ヶ月）': { code: 'deposit', by: 'months', refundable: true },
  '礼金（ヶ月）': { code: 'keyMoney', by: 'months' },
  '仲介手数料（ヶ月）': { code: 'agencyFee', by: 'months' },
  '保証会社費用（円）': { code: 'guarantorFee', by: 'amount' },
  '火災保険（円）': { code: 'fireInsurance', by: 'amount' },
  '鍵交換（円）': { code: 'keyExchange', by: 'amount' },
  'クリーニング費（円）': { code: 'other', by: 'amount', label: 'クリーニング費' },
}
export const sheetColumns = [
  ...Object.keys(fields),
  '最寄駅',
  '路線',
  '駅徒歩（分）',
  ...Object.keys(marks),
  ...Object.keys(costs),
]
export const isSheet = (row: Record<string, string>) => '物件名' in row && '最寄駅' in row
/** Excel in Japan saves CSV as Shift_JIS unless told otherwise. */
export function csvText(data: Buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data)
  } catch {
    return new TextDecoder('shift_jis').decode(data)
  }
}
const amount = (v: string) => Number(v.normalize('NFKC').replace(/[,円¥\s]/g, ''))
const yes = (v = '') => /^(可|はい|○|〇|◯|✓|yes|y|1)$/i.test(v.normalize('NFKC').trim()) || v.trim() === '○'
/** Turns one row of the Japanese sheet into the importer's own columns. */
export async function fromSheet(row: Record<string, string>) {
  check(yes(row['外国籍可']), '外国籍可の物件のみ掲載できます')
  const name = (row['最寄駅'] ?? '').normalize('NFKC').trim().replace(/駅$/, '')
  const found = name ? await db.station.findMany({ where: { nameJa: name }, take: 2 }) : []
  check(found.length === 1, '最寄駅「' + name + '」が見つかりません')
  const station = found[0]!
  const out: Record<string, string> = { stationId: station.id, sourceLocale: 'ja' }
  for (const [label, key] of Object.entries(fields)) {
    const v = row[label]?.trim()
    if (!v) continue
    out[key] = ['title', 'prefecture', 'city', 'addressPublic', 'addressFull', 'description'].includes(key)
      ? v
      : key === 'layout'
        ? v.normalize('NFKC').toUpperCase()
        : key === 'availableFrom'
          ? v.replaceAll('/', '-')
          : String(amount(v))
  }
  const placed = !!out.lat && !!out.lng
  if (!placed) {
    out.lat = String(station.lat)
    out.lng = String(station.lng)
  }
  out.walkMin = String(amount(row['駅徒歩（分）'] ?? ''))
  out.line = row['路線']?.trim() || station.lines[0]!
  out.tags = Object.entries(marks)
    .filter(([label]) => yes(row[label]))
    .map(([, tag]) => tag)
    .join('|')
  out.costItems = JSON.stringify(
    Object.entries(costs).flatMap(([label, { by, ...item }]) => {
      const v = row[label]?.trim()
      return v ? [{ ...item, [by]: amount(v) }] : []
    }),
  )
  return { row: out, placed }
}
