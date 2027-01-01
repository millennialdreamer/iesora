import { roomKeys } from './floor.js'
import { money, layouts } from './rentalMath.js'
export * from './rentalMath.js'
import { z } from 'zod'
import { enums as E } from './enums.js'
import { isCalendarDate, jstDate } from './domain.js'

export const uuid = z.string().uuid()
export const dateOnly = z.string().refine(isCalendarDate, '日期无效')
export const timestamp = z
  .string()
  .datetime({ offset: true })
  .refine((v) => Number.isFinite(Date.parse(v)))
export const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)
export const locale = z.enum(['zh', 'ja', 'en'])
export const text = (max = 1000) => z.string().trim().min(1).max(max)
export const empty = z.object({}).strict()

export const page = z.object({
  cursor: uuid.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
})
export function validBirthDate(value: string, now = new Date()) {
  if (!isCalendarDate(value)) return false
  const today = jstDate(now)
  const age =
    Number(today.slice(0, 4)) - Number(value.slice(0, 4)) - (today.slice(5) < value.slice(5) ? 1 : 0)
  return age >= 13 && age <= 120
}
const phone = z
  .string()
  .trim()
  .regex(/^\+?[1-9\d][\d ()-]{5,23}$/)
  .refine((s) => /^\d{7,15}$/.test(s.replace(/\D/g, '')))
export const codeTarget = z.object({ channel: z.enum(['email', 'sms']), destination: text(254) }).strict()
export function destination(data: z.infer<typeof codeTarget>) {
  return data.channel === 'email'
    ? z.string().email().parse(data.destination).toLowerCase()
    : phone.parse(data.destination).replace(/[ ()-]/g, '')
}
const twoFactor = z
  .string()
  .regex(/^\d{6}$/)
  .optional()
export const verifyInput = codeTarget.extend({
  code: z.string().regex(/^\d{6}$/),
  locale: locale.default('zh'),
  totp: twoFactor,
})
export const googleInput = z
  .object({ idToken: text(8192), locale: locale.default('zh'), totp: twoFactor })
  .strict()
export const contact = z
  .object({ method: z.enum(E.ContactMethod), value: text(254) })
  .strict()
  .refine(
    (x) =>
      x.method === 'email'
        ? z.string().email().safeParse(x.value).success
        : x.method === 'phone'
          ? phone.safeParse(x.value).success
          : x.value.length >= 2,
    '联系方式格式错误',
  )
const isoRegions = new Set(
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(
    ' ',
  ),
)
export const nationality = z
  .string()
  .regex(/^[A-Z]{2}$/)
  .refine((v) => isoRegions.has(v), '请输入有效的 ISO 两位国家或地区代码')
  .describe('ISO 3166-1 alpha-2')
export const profileInput = z
  .object({
    nickname: text(40),
    avatarKey: uuid.nullable(),
    nationality: nationality.nullable(),
    birthDate: dateOnly.refine((d) => validBirthDate(d), '年龄应在 13 到 120 岁之间').nullable(),
    locale,
    schoolId: uuid.nullable(),
    contacts: z
      .array(contact)
      .max(4)
      .refine((a) => new Set(a.map((c) => c.method)).size === a.length),
  })
  .partial()
  .strict()
export const preferences = z.object({ notify: z.boolean(), privacy: z.boolean() }).partial().strict()
export const alertChannels = ['app', 'email', 'line'] as const
export const channelInput = z.object({ channel: z.enum(alertChannels) }).strict()
export const frequencies = ['instant', 'daily', 'weekly', 'off'] as const
export const searchSaveInput = z
  .object({
    name: z.string().trim().min(1).max(80),
    query: z.string().max(1200),
    frequency: z.enum(frequencies).default('daily'),
  })
  .strict()
export const searchEditInput = z
  .object({ name: z.string().trim().min(1).max(80), frequency: z.enum(frequencies) })
  .partial()
  .strict()
export const sharedListInput = z
  .object({
    title: z.string().trim().min(1).max(60),
    propertyIds: z.array(uuid).min(1).max(20),
  })
  .strict()
export const roommateHabits = [
  'quiet',
  'early',
  'late',
  'cook',
  'nosmoke',
  'pet',
  'clean',
  'guests',
] as const
export const roommateInput = z
  .object({
    budgetMax: z.number().int().min(10000).max(500000),
    moveIn: dateOnly.nullable(),
    area: z.string().trim().min(1).max(60),
    habits: z.array(z.enum(roommateHabits)).max(8),
    about: z.string().trim().max(300),
    contact: z.string().trim().min(2).max(80),
    active: z.boolean(),
  })
  .strict()
export const recordingInput = z
  .object({ url: z.string().trim().url().max(500).startsWith('https://') })
  .strict()
export const helloInput = z.object({ text: z.string().trim().min(1).max(200) }).strict()
export const helloReply = z.object({ accept: z.boolean() }).strict()
export const sharedNoteInput = z
  .object({
    propertyId: uuid,
    author: z.string().trim().min(1).max(20),
    authorKey: uuid,
    stars: z.number().int().min(1).max(5),
    text: z.string().trim().max(300).optional(),
  })
  .strict()
export const fileInput = z
  .object({
    purpose: z.enum(E.FilePurpose),
    mime: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/csv']),
    size: z
      .number()
      .int()
      .positive()
      .max(10 * 1024 * 1024),
  })
  .strict()
  .refine(
    (d) =>
      d.mime === 'application/pdf'
        ? ['property', 'contract', 'evidence', 'license'].includes(d.purpose)
        : d.mime === 'text/csv'
          ? d.purpose === 'property' && d.size <= 2 * 1024 * 1024
          : d.size <= 8 * 1024 * 1024,
    '文件类型或大小不符合用途',
  )
export const searchInput = page.extend({ q: z.string().trim().max(120).optional() })
export const schoolInput = searchInput.extend({
  type: z.enum(E.SchoolType).optional(),
  prefecture: text(60).optional(),
})
const arrayQuery = <T extends z.ZodTypeAny>(type: T) =>
  z.preprocess((v) => (typeof v === 'string' ? v.split(',') : v), z.array(type).max(30)).optional()
export const filters = searchInput
  .extend({
    area: text(100).optional(),
    stationId: z
      .string()
      .max(400)
      .refine((v) => v.split(',').every((x) => uuid.safeParse(x).success), '车站编号无效')
      .optional(),
    schoolId: uuid.optional(),
    school2: uuid.optional(),
    to: text(40).optional(),
    prefer: arrayQuery(z.enum(E.PropertyTag)),
    need: arrayQuery(z.enum(E.PropertyTag)),
    tripMax: z.coerce.number().int().min(1).max(240).optional(),
    transferMax: z.coerce.number().int().min(0).max(5).optional(),
    moveIn: dateOnly.optional(),
    freshDays: z.coerce.number().int().min(0).max(365).optional(),
    saveMin: z.coerce.number().int().min(1).max(3).optional(),
    poly: z.string().max(1600).optional(),
    agentId: uuid.optional(),
    layouts: arrayQuery(z.enum(layouts)),
    tags: arrayQuery(z.enum(E.PropertyTag)),
    rentMin: z.coerce.number().int().nonnegative().optional(),
    rentMax: z.coerce.number().int().nonnegative().optional(),
    sizeMin: z.coerce.number().nonnegative().optional(),
    sizeMax: z.coerce.number().nonnegative().optional(),
    walkMax: z.coerce.number().int().min(1).max(60).optional(),
    sort: z
      .enum(['recommended', 'newest', 'rentAsc', 'walkAsc', 'tripAsc', 'yearAsc'])
      .default('recommended'),
    mode: z.enum(['walk', 'all', 'nearby', 'train', 'walking', 'list', 'map']).optional(),
  })
  .strict()
export const costInput = z
  .object({
    code: z.enum(E.CostCode),
    months: z.number().min(0).max(120).multipleOf(0.01).nullish(),
    amount: money.nullish(),
    label: text(90).nullish(),
    refundable: z.boolean().default(false),
    confirmed: z.boolean().optional(),
  })
  .strict()
  .refine((c) => c.code !== 'other' || !!c.label, '请填写其他费用的名称')
export type CostInput = z.input<typeof costInput>
export const listingInput = z
  .object({
    title: text(120),
    buildingName: text(120).nullish(),
    prefecture: text(60),
    city: text(80),
    addressPublic: text(120).refine((a) => !/\d+[-－ー]\d|番地|号室/.test(a), '公开地址只填到町丁目'),
    addressFull: text(240),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    layout: z.enum(layouts),
    sizeSqm: z.number().min(5).max(300).multipleOf(0.01),
    floor: z.number().int().min(-20).max(300),
    totalFloors: z.number().int().min(1).max(300),
    orientation: text(30).nullish(),
    structure: z.enum(E.BuildingStructure).nullish(),
    builtYear: z
      .number()
      .int()
      .min(1800)
      .refine((year) => year <= Number(jstDate().slice(0, 4)) + 5, '建成年份不能超过当前年份后五年')
      .describe('建成年份，不晚于东京当前年份后五年')
      .nullish(),
    rent: money.min(1000),
    mgmtFee: money,
    availableFrom: dateOnly.nullish(),
    tags: z
      .array(z.enum(E.PropertyTag))
      .min(1)
      .max(8)
      .refine((a) => new Set(a).size === a.length),
    description: text(6000),
    sourceLocale: locale.default('ja'),
    schoolId: uuid.nullish(),
    stations: z
      .array(
        z
          .object({
            stationId: uuid,
            line: text(90),
            walkMin: z.number().int().min(1).max(60),
            sort: z.number().int().min(0).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(10),
    photos: z
      .array(
        z
          .object({
            fileKey: uuid,
            kind: z.enum(E.PhotoKind),
            sort: z.number().int().min(0).optional(),
            room: z.enum(roomKeys).nullish(),
            stagedKey: uuid.nullish(),
          })
          .strict(),
      )
      .max(30)
      .default([]),
    costItems: z.array(costInput).max(50).default([]),
  })
  .strict()
export type ListingInput = z.input<typeof listingInput>
export const hideInput = z
  .object({
    reason: z.enum(['leased', 'withdrawn', 'listing_error', 'other']),
    note: text().optional(),
    inquiryId: uuid.optional(),
  })
  .strict()
export const extractInput = z
  .object({
    type: z.enum(['text', 'image']),
    text: text(20000).optional(),
    fileKeys: z.array(uuid).min(1).max(10).optional(),
  })
  .strict()
  .refine((d) => (d.type === 'text' ? !!d.text : !!d.fileKeys))
export const inquiryInput = z
  .object({ message: text(4000).optional(), contact: contact.optional() })
  .strict()
export const outcomeInput = z
  .object({
    outcome: z.enum(['looking', 'signed', 'none']),
    bypassReported: z.boolean(),
    note: text().optional(),
  })
  .strict()
export const ledgerFilter = page.extend({
  status: z.enum(E.InquiryStatus).optional(),
  month: month.optional(),
  propertyId: uuid.optional(),
})
export const statusInput = z
  .object({ status: z.enum(['contacted', 'viewing', 'lost', 'closed']), note: text().optional() })
  .strict()
export const signedInput = z.object({ signedAt: timestamp, monthlyRent: money.min(1000) }).strict()
export const quoteInput = z
  .object({
    items: z.array(costInput).min(8).max(50),
    startDate: dateOnly,
    overseas: z.enum(['yes', 'no', 'unknown']),
    note: text(500).optional(),
  })
  .strict()
export const messageInput = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), body: text(4000) }).strict(),
  z.object({ type: z.literal('image'), fileKey: uuid }).strict(),
])
export const readInput = z.union([
  z.object({ ids: z.array(uuid).min(1).max(100) }).strict(),
  z.object({ all: z.literal(true) }).strict(),
])
export const slots = z
  .array(z.object({ startAt: timestamp, endAt: timestamp }).strict())
  .min(1)
  .max(3)
export function validSlots(rows: z.infer<typeof slots>, now = new Date()) {
  const last = jstDate(new Date(+now + 14 * 86400000))
  return rows.every(({ startAt, endAt }) => {
    const start = new Date(startAt),
      end = new Date(endAt)
    return (
      start < end &&
      jstDate(start) > jstDate(now) &&
      jstDate(end) <= last &&
      jstDate(start) === jstDate(end)
    )
  })
}
export const viewingInput = z
  .object({ mode: z.enum(E.ViewingMode), candidateSlots: slots, contact, note: text().optional() })
  .strict()
export const slotIndex = z.object({ slotIndex: z.number().int().min(0).max(2) }).strict()
export const reasonInput = z.object({ reason: text() }).strict()
export const applicationInput = z
  .object({
    feeVersion: z.string().length(64).optional(),
    viewingId: uuid.optional(),
    skipViewingReason: z.enum(['overseas', 'other']).optional(),
    desiredMoveInDate: dateOnly,
    occupants: z.number().int().min(1).max(30),
    message: text(2000).optional(),
  })
  .strict()
export const versionInput = z.object({ version: z.number().int().min(1) }).strict()
export const contractInput = versionInput.extend({
  costItems: z.array(costInput).max(50),
  terms: z
    .array(
      z
        .object({
          code: z.enum([
            'renewalFee',
            'moveOutCleaning',
            'noticeMonths',
            'pets',
            'instruments',
            'deductionRule',
            'other',
          ]),
          value: z.union([text(), z.number(), z.boolean()]),
          note: text().optional(),
        })
        .strict(),
    )
    .max(80),
  note: z.string().max(4000).default(''),
})
export const attachInput = z.object({ fileKey: uuid }).strict()
export const leasePhotos = z
  .object({
    phase: z.enum(E.PhotoPhase),
    items: z
      .array(attachInput.extend({ caption: z.string().max(300).optional() }))
      .min(1)
      .max(30),
  })
  .strict()
export const reviewInput = z.object({ stars: z.number().int().min(1).max(5), body: text(2000) }).strict()
export const agreementInput = attachInput
  .extend({ startsOn: dateOnly, endsOn: dateOnly.optional(), note: text().optional() })
  .refine((v) => !v.endsOn || v.endsOn >= v.startsOn)
export const agentInput = z
  .object({
    company: text(120),
    licenseNo: text(90),
    representative: text(80),
    phone,
    licenseFileKey: uuid,
    consent: z.literal(true),
  })
  .strict()
export const reportInput = z
  .object({
    targetType: z.enum(E.ReportTarget),
    targetId: uuid,
    reason: z.enum(E.ReportReason),
    note: z.string().trim().max(2000).optional(),
    evidenceKeys: z.array(uuid).max(12).default([]),
  })
  .strict()
export const translationInput = z
  .object({
    targetType: z.enum(['property', 'message', 'review']),
    targetId: uuid,
    field: z.enum(['description', 'title', 'body']),
    targetLocale: locale,
  })
  .strict()
const score = z.number().int().min(-100).max(100)
export const settingsInput = z
  .object({
    billing: z.object({ enabled: z.boolean() }).strict(),
    serviceFeeRateBp: z.number().int().min(0).max(10000),
    followupDays: z.number().int().min(1).max(365),
    features: z
      .object({ community: z.boolean(), stays: z.boolean(), payment: z.boolean(), cashback: z.boolean() })
      .strict(),
    credit: z
      .object({ base: score, deal: score, fiveStar: score, fastReply: score, report: score, bypass: score })
      .strict(),
  })
  .strict()
export const settingsPatch = settingsInput.deepPartial()
export type PlatformSettings = z.infer<typeof settingsInput>
