import { z } from 'zod'
import { Prisma, type ViewingStatus } from '@prisma/client'
import {
  empty,
  page,
  reasonInput,
  slots,
  slotIndex,
  validSlots,
  viewingInput,
  recordingInput,
} from '@iesora/shared'
import { db } from './db.js'
import { route } from './http.js'
import {
  allow,
  audit,
  change,
  check,
  conflict,
  found,
  idempotent,
  json,
  lock,
  notify,
  pageArgs,
  pageResult,
  parties,
  transaction,
  type Tx,
  type Actor,
} from './core.js'
import { openInquiry, moveInquiry } from './inquiries.js'

const edges = {
  requested: ['rescheduling', 'confirmed', 'cancelled'],
  rescheduling: ['requested', 'confirmed', 'cancelled'],
  confirmed: ['completed', 'no_show', 'cancelled', 'requested', 'rescheduling'],
}
route(
  'post',
  '/properties/:id/viewings',
  'login',
  '提交看房的 1 到 3 个候选时段',
  viewingInput,
  ({ id, input, user, key }) =>
    idempotent(user.id, key, ['viewing', id, input], async (tx) => {
      check(validSlots(input.candidateSlots), '请选择东京时间明天起 14 天内的有效时段')
      const inquiry = await openInquiry(tx, id, user.id, { contact: input.contact })
      conflict(inquiry.status !== 'signed')
      const viewing = await tx.viewing.create({
        data: {
          propertyId: id,
          inquiryId: inquiry.id,
          studentId: user.id,
          agentId: inquiry.agentId,
          mode: input.mode,
          candidateSlots: json(input.candidateSlots),
          contactMethod: input.contact.method,
          contactValue: input.contact.value,
          note: input.note,
        },
      })
      await audit(tx, user.id, 'viewing.request', 'viewing', viewing.id, undefined, { status: 'requested' })
      const { userId } = await tx.agent.findUniqueOrThrow({ where: { id: inquiry.agentId } })
      await notify(tx, userId, 'viewing.requested', { viewingId: viewing.id, propertyId: id })
      return { viewing }
    }),
  'ViewingResult',
)
for (const who of ['me', 'partner'])
  route(
    'get',
    '/' + who + '/viewings',
    who === 'me' ? 'student' : 'agent',
    who === 'me' ? '我的预约' : '中介预约',
    page,
    async (c) => {
      const where = who === 'me' ? { studentId: c.user.id } : { agentId: c.agentId }
      return pageResult(
        await db.viewing.findMany({ where, include: parties, ...pageArgs(c.input) }),
        c.input,
      )
    },
    'Viewing[]',
  )
type Patch = Prisma.ViewingUncheckedUpdateManyInput
async function act(
  tx: Tx,
  user: Actor,
  id: string,
  action: 'reschedule' | 'confirm' | 'propose' | 'accept' | 'cancel' | 'complete' | 'no-show',
  input: {
    slotIndex?: number
    meetingPlace?: string
    slots?: z.output<typeof slots>
    reason?: string
  } = {},
) {
  const prior = found(await tx.viewing.findUnique({ where: { id } }))
  await lock(tx, 'agent:' + prior.agentId)
  const v = found(
    await tx.viewing.findUnique({
      where: { id },
      include: { agent: { select: { userId: true } }, inquiry: true },
    }),
  )
  const isAgent =
    user.role === 'agent' && user.agent?.verifyStatus === 'approved' && user.agent.id === v.agentId
  const isStudent = user.id === v.studentId
  allow(
    action === 'cancel'
      ? isAgent || isStudent
      : action === 'accept' || action === 'reschedule'
        ? isStudent
        : isAgent,
  )
  let status: ViewingStatus
  const patch: Patch = {}
  if (action === 'confirm' || action === 'accept') {
    conflict(v.status === (action === 'confirm' ? 'requested' : 'rescheduling'))
    const selected = slots.parse(v.candidateSlots)[input.slotIndex!]
    check(selected && new Date(selected.startAt) > new Date(), '请选择未过期的候选时段')
    status = 'confirmed'
    patch.confirmedSlot = json(selected)
    patch.meetingPlace = input.meetingPlace
    let q = v.inquiry
    if (q.status === 'new') q = await moveInquiry(tx, q, 'contacted', user.id)
    if (q.status === 'contacted') q = await moveInquiry(tx, q, 'viewing', user.id)
    conflict(q.status === 'viewing')
  } else if (action === 'propose' || action === 'reschedule') {
    check(input.slots && validSlots(input.slots), '候选时间必须在明天起 14 天内')
    status = action === 'propose' ? 'rescheduling' : 'requested'
    if (action === 'reschedule' && v.status === 'requested') conflict(false, '等待中介回复后可再改期')
    patch.confirmedSlot = Prisma.DbNull
    patch.meetingPlace = null
    patch.candidateSlots = json(input.slots)
  } else if (action === 'cancel') {
    status = 'cancelled'
    patch.cancelledBy = user.id
    patch.cancelReason = input.reason
  } else status = action === 'complete' ? 'completed' : 'no_show'
  change(v.status, status, edges)
  const result = await tx.viewing.updateMany({
    where: { id, status: v.status },
    data: { ...patch, status },
  })
  conflict(result.count)
  await audit(tx, user.id, 'viewing.' + action, 'viewing', id, { status: v.status }, { status })
  await notify(tx, isAgent ? v.studentId : v.agent.userId, 'viewing.' + status, {
    viewingId: id,
    propertyId: v.propertyId,
  })
  return { viewing: await tx.viewing.findUniqueOrThrow({ where: { id } }) }
}
route(
  'post',
  '/me/viewings/:id/reschedule',
  'student',
  '重新提出看房时间',
  z.object({ slots }).strict(),
  (c) => transaction((tx) => act(tx, c.user, c.id, 'reschedule', c.input)),
  'ViewingResult',
)
route(
  'post',
  '/partner/viewings/:id/confirm',
  'agent',
  '确认租客选择的时段',
  slotIndex.extend({ meetingPlace: z.string().max(300).optional() }),
  (c) => transaction((tx) => act(tx, c.user, c.id, 'confirm', c.input)),
  'ViewingResult',
)
route(
  'post',
  '/partner/viewings/:id/propose',
  'agent',
  '另提看房时段',
  z.object({ slots }).strict(),
  (c) => transaction((tx) => act(tx, c.user, c.id, 'propose', c.input)),
  'ViewingResult',
)
route(
  'post',
  '/me/viewings/:id/accept',
  'student',
  '接受中介建议的时段',
  slotIndex,
  (c) => transaction((tx) => act(tx, c.user, c.id, 'accept', c.input)),
  'ViewingResult',
)
route(
  'post',
  '/viewings/:id/cancel',
  'login',
  '双方取消预约',
  reasonInput,
  (c) => transaction((tx) => act(tx, c.user, c.id, 'cancel', c.input)),
  'ViewingResult',
)
for (const a of ['complete', 'no-show'] as const)
  route(
    'post',
    '/partner/viewings/:id/' + a,
    'agent',
    a === 'complete' ? '已完成看房' : '标记未到场',
    empty,
    (c) => transaction((tx) => act(tx, c.user, c.id, a)),
    'ViewingResult',
  )

route(
  'post',
  '/partner/viewings/:id/recording',
  'agent',
  '看房后给租客留下录像链接',
  recordingInput,
  ({ id, agentId, user, input }) =>
    transaction(async (tx) => {
      const v = found(await tx.viewing.findUnique({ where: { id } }))
      allow(v.agentId === agentId)
      conflict(['confirmed', 'completed'].includes(v.status))
      await tx.viewing.update({ where: { id }, data: { recordingUrl: input.url } })
      await audit(tx, user.id, 'viewing.recording', 'viewing', id)
      await notify(tx, v.studentId, 'viewing.recording', { viewingId: id, propertyId: v.propertyId })
      return { viewing: await tx.viewing.findUniqueOrThrow({ where: { id } }) }
    }),
  'ViewingResult',
)
