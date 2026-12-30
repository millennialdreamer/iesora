import { enums } from './enums.js'
import type { CostInput } from './validation.js'
export const languages = { zh: '简体中文', ja: '日本語', en: 'English' } as const
export type Lang = keyof typeof languages
type Values<T extends keyof typeof enums> = (typeof enums)[T][number]
export type Role = Values<'Role'>
export const tags = enums.PropertyTag
export type Tag = Values<'PropertyTag'>
export const channels = enums.ContactMethod
export type Channel = Values<'ContactMethod'>
export type Contact = { method: Channel; value: string }
export type Purpose = Values<'FilePurpose'>
export type Features = { community: boolean; stays: boolean; payment: boolean; cashback: boolean }
export interface Identified {
  id: string
}
export interface Row extends Identified {
  createdAt: string
  updatedAt: string
}
export type Page<T> = { items: T[]; nextCursor: string | null; total?: number }
export type Agent = Identified & {
  company: string
  licenseNo: string
  rating: number
  creditScore: number
  dealCount: number
  reviewCount: number
  activeListings: number
  verified: boolean
}
export type PrivateAgent = Agent & {
  userId: string
  verifyStatus: Values<'VerifyStatus'>
  rejectReason: string | null
  representative: string
  licenseFileKey: string
  phone: string
}
export type User = Identified & {
  role: Role
  email: string | null
  phone: string | null
  locale: Lang
  avatarUrl: string | null
  avatarKey: string | null
  nickname: string
  nationality: string | null
  birthDate: string | null
  schoolId: string | null
  contacts?: Contact[]
  onboarded: boolean
  agent?: PrivateAgent | null
}
export type Me = {
  user: User
  agent: PrivateAgent | null
  counts: { favorites: number; inquiries: number; viewings: number; applications: number; unread: number }
}
export type Session = { accessToken: string; user: User; isNewUser: boolean }
export interface Place extends Identified {
  nameJa: string
  nameKana: string
  nameZh: string
  aliases: string[]
  lat: number
  lng: number
}
export interface School extends Place {
  nameEn: string | null
  prefecture: string
  city: string
  type: Values<'SchoolType'>
  propertyCount: number
}
export interface Station extends Place {
  lines: string[]
}
export type Cost = Omit<CostInput, 'amount' | 'confirmed'> & {
  amount: number | null
  confirmed: boolean
  refundable: boolean
}
export type Breakdown = { items: Cost[]; total: number; unconfirmed: Cost[] }
export type Property = Row & {
  title: string
  agentId: string
  agent: Agent
  buildingName: string | null
  prefecture: string
  city: string
  addressPublic: string
  addressFull?: string
  lat: number
  lng: number
  layout: string
  sizeSqm: number
  floor: number
  totalFloors: number
  orientation: string | null
  structure: string | null
  builtYear: number | null
  rent: number
  mgmtFee: number
  monthly: number
  availableFrom: string | null
  tags: Tag[]
  description: string
  sourceLocale: Lang
  status: Values<'PropertyStatus'>
  availabilityConfirmedAt: string
  publishedAt: string | null
  viewCount: number
  rejectReason?: string | null
  delistReason?: string | null
  nearestStation: string
  walkMin: number
  school: string
  firstSchoolId: string | null
  firstSchool: School | null
  art: number
  stations: { stationId: string; line: string; walkMin: number; sort: number; station: Station }[]
  photos: {
    fileKey: string
    kind: 'photo' | 'floorplan'
    url: string
    thumbnailUrl: string
    sort: number
  }[]
  commute?: { meters: number; walkMin: number; estimated: true }
  initialTotal?: number
  unconfirmedCount?: number
}
export type PropertyDetail = { property: Property; agent: Agent; costs: Breakdown; isFavorite: boolean }
export type Filter = {
  q?: string
  area?: string
  schoolId?: string
  stationId?: string
  agentId?: string
  rentMin?: number
  rentMax?: number
  sizeMin?: number
  sizeMax?: number
  walkMax?: number
  layouts?: string[]
  tags?: Tag[]
  sort?: 'recommended' | 'rentAsc' | 'walkAsc' | 'newest'
  limit?: number
  cursor?: string
}
export type Brief = Pick<Property, 'id' | 'title' | 'rent' | 'mgmtFee' | 'art' | 'layout' | 'status'>
export type Parties = { property: Brief; agent: Agent; student: { id: string; nickname: string } }
export type Inquiry = Row &
  Parties & {
    no: string
    propertyId: string
    studentId: string
    agentId: string
    threadId: string
    status: Values<'InquiryStatus'>
    userOutcome: Values<'Outcome'>
    signedAt: string | null
    signedRent: number | null
    markedSignedAt: string | null
    markedRent: number | null
    awaitingTenant: boolean
    followupDueAt: string
    followupSentAt: string | null
    bypassReported: boolean
    propertySnapshot: { title: string; rent: number; mgmtFee?: number }
    claimStatus: string | null
    contact: Contact | null
    thread?: { messages: Message[] }
  }
export type Slot = { startAt: string; endAt: string }
export type Viewing = Row &
  Parties & {
    inquiryId: string
    propertyId: string
    mode: 'online' | 'onsite'
    candidateSlots: Slot[]
    confirmedSlot: Slot | null
    contactMethod: Channel
    contactValue: string
    note: string | null
    meetingPlace: string | null
    status: Values<'ViewingStatus'>
    cancelReason: string | null
  }
export type Message = Row & {
  threadId: string
  senderId: string
  type: 'text' | 'image'
  body: string | null
  fileKey: string | null
  readAt: string | null
}
export type Thread = Row & {
  inquiry: Parties & { id: string }
  messages: Message[]
  unreadCount: number
  lastMessageAt: string
}
export type Notice = Row & { type: string; params: Record<string, string>; readAt: string | null }
export type Statement = Row & {
  agent: Agent
  month: string
  inquiryCount: number
  dealCount: number
  amount: number
  status: Values<'StatementStatus'>
  disputeNote: string | null
}
export type StatementDetail = {
  statement: Statement
  lines: (Row & { inquiry: Inquiry; kind: Values<'LineKind'>; amount: number })[]
}
export type Application = Row &
  Parties & {
    propertyId: string
    inquiryId: string
    desiredMoveInDate: string
    occupants: number
    message: string | null
    decisionNote: string | null
    status: Values<'ApplicationStatus'>
    skipViewingReason: string | null
    contract: Pick<Contract, 'id' | 'status' | 'version'> | null
  }
export type Term = { code: string; value: string | number | boolean; note?: string }
export type Contract = Row & {
  applicationId: string
  application: Application
  monthlyRent: number
  mgmtFee: number
  version: number
  terms: Term[]
  note: string | null
  status: Values<'ContractStatus'>
  endReason: string | null
}
export type Review = Row & { stars: number; body: string; reviewerId: string; revealedAt: string | null }
export type ContractDetail = {
  contract: Contract
  costs: Breakdown
  files: (Row & { fileKey: string; version: number })[]
  photos: (Row & { fileKey: string; caption?: string; phase: string })[]
  reviews: Review[]
}
export type Report = Row & {
  targetType: string
  targetId: string
  reason: string
  note?: string
  result?: string
  status: Values<'ReportStatus'>
  evidenceKeys: string[]
}
export type AgencyStats = {
  liveListings: number
  inquiries: number
  signed: number
  conversionRate: number
  pendingStatements: number
  creditScore: number
  creditBreakdown: { code: string; count: number; points: number; delta: number }[]
}
export type AdminStats = {
  liveListings: number
  inquiries: number
  signed: number
  pending: Record<string, number>
}
export function yen(value: number) {
  return '¥' + value.toLocaleString('en-US')
}
export function jstDate(now = new Date()) {
  return new Date(+now + 9 * 3600000).toISOString().slice(0, 10)
}
export function tokyoTime(value: string) {
  return new Date(+new Date(value) + 9 * 3600000).toISOString().slice(0, 16).replace('T', ' ')
}
export function isCalendarDate(date: string) {
  const d = new Date(date + 'T00:00:00Z')
  return /^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(+d) && d.toISOString().slice(0, 10) === date
}
export function makeSlot(value: string, duration = 45): Slot {
  const start = new Date(value + (value.length === 16 ? ':00' : '') + '+09:00')
  return { startAt: start.toISOString(), endAt: new Date(+start + duration * 60000).toISOString() }
}
export function localized(s: School | Station, lang: Lang) {
  return lang === 'zh'
    ? s.nameZh
    : lang === 'en'
      ? ('nameEn' in s ? s.nameEn : s.aliases[0]) || s.nameJa
      : s.nameJa
}
export const guideSlugs = ['initial-costs', 'online-viewing', 'walk-the-route']
