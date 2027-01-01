import { z } from 'zod'
import {
  Prisma,
  type Contract,
  type ContractApplication,
  type ApplicationStatus,
  type ContractStatus,
} from '@prisma/client'
import {
  applicationInput,
  attachInput,
  contractInput,
  empty,
  enums,
  jstDate,
  leasePhotos,
  page,
  reasonInput,
  reviewInput,
  versionInput,
} from '@iesora/shared'
import { db } from './db.js'
import { route } from './http.js'
import {
  allow,
  audit,
  change,
  check,
  conflict,
  day,
  found,
  idempotent,
  json,
  lock,
  newest,
  notify,
  pageArgs,
  pageResult,
  parties,
  transaction,
  type Actor,
  type Tx,
} from './core.js'
import { owned } from './files.js'
import { currentOffer } from './offers.js'
import { openInquiry } from './inquiries.js'
import { recordDeal, reputation } from './ledger.js'
import { changeProperty, costs, setCosts } from './properties.js'

export const applicationEdges = {
  pending: ['reviewing', 'rejected', 'withdrawn'],
  reviewing: ['needs_info', 'approved', 'rejected', 'withdrawn'],
  needs_info: ['reviewing', 'rejected', 'withdrawn'],
  approved: ['completed', 'withdrawn', 'cancelled'],
}
const contractEdges = {
  draft: ['agent_confirmed', 'cancelled'],
  agent_confirmed: ['draft', 'signed', 'cancelled'],
  signed: ['terminated'],
}
const appDetails = {
  ...parties,
  contract: { select: { id: true, version: true, status: true, signedAt: true } },
} satisfies Prisma.ContractApplicationInclude
route(
  'post',
  '/properties/:id/applications',
  'student',
  '提交入住申请',
  applicationInput,
  ({ user, input, id, key }) =>
    idempotent(user.id, key, ['application', id, input], async (tx) => {
      check(input.desiredMoveInDate >= jstDate(), '入住日期不能在过去')
      const inquiry = await openInquiry(tx, id, user.id)
      conflict(
        !(await tx.contractApplication.findFirst({ where: { propertyId: id, status: 'approved' } })),
        '此房源已进入签约阶段',
      )
      const offer = await currentOffer(tx, id, user.id)
      conflict(
        input.feeVersion === undefined ? !offer.quoteId : offer.version === input.feeVersion,
        '费用已更新，请重新核对后提交',
      )
      const viewing = await tx.viewing.findFirst({
        where: {
          id: input.viewingId,
          propertyId: id,
          studentId: user.id,
          status: { in: ['confirmed', 'completed'] },
        },
        orderBy: newest,
      })
      if (input.viewingId) found(viewing)
      check(viewing || input.skipViewingReason, '没有已确认看房时请填写跳过看房的原因')
      const application = await tx.contractApplication.create({
        data: {
          studentId: user.id,
          propertyId: id,
          agentId: inquiry.agentId,
          inquiryId: inquiry.id,
          feeSnapshot: json(offer),
          viewingId: viewing?.id,
          skipViewingReason: viewing ? null : input.skipViewingReason,
          desiredMoveInDate: new Date(input.desiredMoveInDate),
          occupants: input.occupants,
          message: input.message,
        },
      })
      await audit(tx, user.id, 'application.submit', 'application', application.id, undefined, {
        status: 'pending',
      })
      const agent = await tx.agent.findUniqueOrThrow({ where: { id: inquiry.agentId } })
      await notify(tx, agent.userId, 'application.submitted', {
        applicationId: application.id,
        propertyId: id,
      })
      return { application }
    }),
  'ApplicationResult',
)
for (const side of ['me', 'partner']) {
  route(
    'get',
    '/' + side + '/applications',
    side === 'me' ? 'student' : 'agent',
    side === 'me' ? '我的入住申请' : '申请审核列表',
    page.extend({ status: z.enum(enums.ApplicationStatus).optional() }),
    async (c) => {
      const owner = side === 'me' ? { studentId: c.user.id } : { agentId: c.agentId }
      return pageResult(
        await db.contractApplication.findMany({
          where: { ...owner, status: c.input.status },
          include: appDetails,
          ...pageArgs(c.input),
        }),
        c.input,
      )
    },
    'ContractApplication[]',
  )
  route(
    'get',
    '/' + side + '/applications/:id',
    side === 'me' ? 'student' : 'agent',
    '申请详情与合同进度',
    empty,
    async (c) => {
      const owner = side === 'me' ? { studentId: c.user.id } : { agentId: c.agentId }
      return found(
        await db.contractApplication.findFirst({ where: { ...owner, id: c.id }, include: appDetails }),
      )
    },
    'ContractApplication',
  )
}
async function applicationMove(
  tx: Tx,
  userId: string,
  app: ContractApplication,
  status: ApplicationStatus,
  note?: string,
) {
  change(app.status, status, applicationEdges)
  const result = await tx.contractApplication.updateMany({
    where: { id: app.id, status: app.status },
    data: { status, decisionNote: note },
  })
  conflict(result.count)
  await audit(
    tx,
    userId,
    'application.' + status,
    'application',
    app.id,
    { status: app.status },
    { status },
  )
  const agent = await tx.agent.findUniqueOrThrow({ where: { id: app.agentId } })
  await notify(tx, userId === app.studentId ? agent.userId : app.studentId, 'application.' + status, {
    applicationId: app.id,
    propertyId: app.propertyId,
  })
  return tx.contractApplication.findUniqueOrThrow({ where: { id: app.id } })
}
async function handleReview(
  tx: Tx,
  user: Actor,
  id: string,
  kind: 'review' | 'request-info' | 'supplement',
  reason?: string,
) {
  const app = found(await tx.contractApplication.findUnique({ where: { id } }))
  await lock(tx, 'agent:' + app.agentId)
  const prior = found(await tx.contractApplication.findUnique({ where: { id } }))
  const student = kind === 'supplement'
  allow(student ? prior.studentId === user.id : prior.agentId === user.agent?.id)
  conflict(prior.status === (student ? 'needs_info' : kind === 'review' ? 'pending' : 'reviewing'))
  const updated = await applicationMove(
    tx,
    user.id,
    prior,
    kind === 'request-info' ? 'needs_info' : 'reviewing',
    student ? (prior.decisionNote ?? undefined) : reason,
  )
  const application = student
    ? await tx.contractApplication.update({ where: { id }, data: { supplement: reason } })
    : updated
  return { application }
}
route(
  'post',
  '/partner/applications/:id/review',
  'agent',
  '受理并开始审核',
  empty,
  (c) => transaction((tx) => handleReview(tx, c.user, c.id, 'review')),
  'ApplicationResult',
)
route(
  'post',
  '/partner/applications/:id/request-info',
  'agent',
  '要求补充资料',
  reasonInput,
  (c) => transaction((tx) => handleReview(tx, c.user, c.id, 'request-info', c.input.reason)),
  'ApplicationResult',
)
route(
  'post',
  '/me/applications/:id/supplement',
  'student',
  '补交说明后继续审核',
  reasonInput,
  (c) => transaction((tx) => handleReview(tx, c.user, c.id, 'supplement', c.input.reason)),
  'ApplicationResult',
)
async function contractMove(
  tx: Tx,
  userId: string,
  c: Contract,
  status: ContractStatus,
  patch: Prisma.ContractUncheckedUpdateManyInput = {},
) {
  change(c.status, status, contractEdges)
  const hit = await tx.contract.updateMany({
    where: { id: c.id, status: c.status, version: c.version },
    data: { ...patch, status },
  })
  conflict(hit.count, '合同已更新，请重新阅读')
  await audit(
    tx,
    userId,
    'contract.' + status,
    'contract',
    c.id,
    { status: c.status, version: c.version },
    { status, version: c.version },
  )
  return tx.contract.findUniqueOrThrow({ where: { id: c.id } })
}
async function decide(
  tx: Tx,
  user: Actor,
  id: string,
  status: 'approved' | 'rejected' | 'withdrawn',
  reason?: string,
) {
  const old = found(await tx.contractApplication.findUnique({ where: { id } }))
  await lock(tx, 'agent:' + old.agentId)
  const prior = await tx.contractApplication.findUniqueOrThrow({
    where: { id },
    include: { property: true, contract: true },
  })
  allow(status === 'withdrawn' ? prior.studentId === user.id : prior.agentId === user.agent?.id)
  const application = await applicationMove(tx, user.id, prior, status, reason)
  if (status === 'approved') {
    conflict(prior.property.status === 'published', '房源不在架')
    // Same agent advisory lock as submissions. Both selection and peer decisions commit, or neither does.
    const others = await tx.contractApplication.findMany({
      where: {
        id: { not: id },
        propertyId: prior.propertyId,
        status: { in: ['pending', 'reviewing', 'needs_info'] },
      },
    })
    for (const other of others)
      await applicationMove(tx, user.id, other, 'rejected', '本轮已有其他申请进入签约')
    const offer = prior.feeSnapshot as unknown as import('@iesora/shared').ReviewedOffer | null
    const contract = await tx.contract.create({
      data: {
        applicationId: id,
        monthlyRent: offer?.rent ?? prior.property.rent,
        mgmtFee: offer?.mgmtFee ?? prior.property.mgmtFee,
      },
    })
    const rows = offer?.costs ?? (await costs(tx, prior.propertyId))
    await setCosts(tx, contract.id, 'contract', contract.monthlyRent, contract.mgmtFee, rows.items)
    await audit(tx, user.id, 'contract.create', 'contract', contract.id, undefined, {
      status: 'draft',
      version: 1,
    })
    return { application, contract }
  }
  if (status === 'withdrawn' && prior.contract)
    await contractMove(tx, user.id, prior.contract, 'cancelled', {
      endReason: 'application_withdrawn',
      endedAt: new Date(),
    })
  return { application }
}
route(
  'post',
  '/partner/applications/:id/approve',
  'agent',
  '同意申请并创建合同草稿',
  empty,
  (c) => transaction((tx) => decide(tx, c.user, c.id, 'approved')),
  'ApplicationResult',
)
route(
  'post',
  '/partner/applications/:id/reject',
  'agent',
  '拒绝申请',
  reasonInput.partial(),
  (c) => transaction((tx) => decide(tx, c.user, c.id, 'rejected', c.input.reason)),
  'ApplicationResult',
)
route(
  'post',
  '/me/applications/:id/withdraw',
  'student',
  '撤回申请',
  empty,
  (c) => transaction((tx) => decide(tx, c.user, c.id, 'withdrawn')),
  'ApplicationResult',
)

async function participant(tx: Tx, user: Actor, id: string, writing = false) {
  if (writing) {
    const ref = found(
      await tx.contract.findUnique({
        where: { id },
        select: { application: { select: { agentId: true } } },
      }),
    )
    await lock(tx, 'agent:' + ref.application.agentId)
  }
  const c = found(
    await tx.contract.findUnique({
      where: { id },
      include: {
        application: {
          include: { ...parties, agent: { select: { ...parties.agent.select, userId: true } } },
        },
      },
    }),
  )
  const isStudent = user.id === c.application.studentId
  const isAgent =
    user.role === 'agent' &&
    user.agent?.verifyStatus === 'approved' &&
    c.application.agentId === user.agent.id
  allow(isStudent || isAgent)
  const peer = isStudent ? c.application.agent.userId : c.application.studentId
  return { c, isStudent, isAgent, peer }
}
route(
  'get',
  '/contracts/:id',
  'login',
  '双方查看合同、费用、附件和已公开评价',
  empty,
  async ({ user, id }) => {
    const { c } = await participant(db, user, id)
    const where = { contractId: id }
    const [fees, files, photos, reviews] = await Promise.all([
      costs(db, id, 'contract'),
      db.contractFile.findMany({ where, orderBy: newest }),
      db.leasePhoto.findMany({ where, orderBy: newest }),
      db.review.findMany({
        where: { ...where, OR: [{ revealedAt: { not: null } }, { reviewerId: user.id }] },
      }),
    ])
    return { contract: c, costs: fees, files, photos, reviews }
  },
  'ContractDetail',
)
route(
  'put',
  '/partner/contracts/:id',
  'agent',
  '按版本保存新合同并撤销旧确认',
  contractInput,
  ({ user, id, input }) =>
    transaction(async (tx) => {
      const { c, peer, isAgent } = await participant(tx, user, id, true)
      allow(isAgent)
      conflict(c.version === input.version, '合同已更新，请根据最新版修改')
      conflict(['draft', 'agent_confirmed'].includes(c.status))
      const result = await tx.contract.updateMany({
        where: { id, version: c.version, status: c.status },
        data: {
          version: { increment: 1 },
          status: 'draft',
          terms: json(input.terms),
          note: input.note,
          agentConfirmedAt: null,
          tenantConfirmedAt: null,
        },
      })
      conflict(result.count)
      await setCosts(tx, id, 'contract', c.monthlyRent, c.mgmtFee, input.costItems)
      await audit(
        tx,
        user.id,
        'contract.save',
        'contract',
        id,
        { version: c.version, status: c.status },
        { version: c.version + 1, status: 'draft' },
      )
      await notify(tx, peer, 'contract.updated', {
        contractId: id,
        version: c.version + 1,
        applicationId: c.applicationId,
      })
      return tx.contract.findUniqueOrThrow({ where: { id } })
    }),
  'Contract',
)
route(
  'post',
  '/contracts/:id/files',
  'login',
  '追加合同文件',
  attachInput,
  ({ user, id, input }) =>
    transaction(async (tx) => {
      const { c, peer } = await participant(tx, user, id, true)
      conflict(c.status !== 'cancelled')
      await owned(tx, user.id, [input.fileKey], 'contract')
      const file = await tx.contractFile.create({
        data: { contractId: id, uploadedBy: user.id, version: c.version, fileKey: input.fileKey },
      })
      await audit(tx, user.id, 'contract.append', 'contract', id, undefined, {
        version: c.version,
        fileId: file.id,
      })
      await notify(tx, peer, 'contract.file', { contractId: id, applicationId: c.applicationId })
      return file
    }),
  'ContractFile',
)
route(
  'post',
  '/partner/contracts/:id/confirm',
  'agent',
  '中介确认当前合同版本',
  versionInput,
  ({ user, id, input }) =>
    transaction(async (tx) => {
      const { c, peer, isAgent } = await participant(tx, user, id, true)
      allow(isAgent)
      conflict(input.version === c.version, '合同版本已更新')
      conflict(await tx.contractFile.count({ where: { contractId: id } }), '请先附上合同文件')
      const updated = await contractMove(tx, user.id, c, 'agent_confirmed', {
        agentConfirmedAt: new Date(),
      })
      await notify(tx, peer, 'contract.agent_confirmed', { applicationId: c.applicationId, contractId: id })
      return updated
    }),
  'Contract',
)

route(
  'post',
  '/me/contracts/:id/confirm',
  'student',
  '租客确认并原子完成签约',
  versionInput,
  ({ user, id, input }) =>
    transaction(async (tx) => {
      const { c, isStudent, peer } = await participant(tx, user, id, true)
      allow(isStudent)
      conflict(input.version === c.version, '合同版本已更新，请重新阅读')
      const app = c.application
      const signedAt = new Date()
      const updated = await contractMove(tx, user.id, c, 'signed', {
        tenantConfirmedAt: signedAt,
        signedAt,
      })
      await applicationMove(tx, user.id, app, 'completed')
      const p = await tx.property.findUniqueOrThrow({ where: { id: app.propertyId } })
      await changeProperty(tx, p, 'rented', user.id, 'property.contract', { delistReason: 'leased' })
      const original = await tx.inquiry.findUniqueOrThrow({ where: { id: app.inquiryId } })
      const q =
        original.status === 'signed'
          ? original
          : await tx.inquiry.update({
              where: { id: app.inquiryId },
              data: { userOutcome: 'signed', userOutcomeAt: signedAt },
            })
      await recordDeal(tx, q, signedAt, c.monthlyRent, user.id, id)
      await notify(tx, peer, 'contract.signed', { applicationId: app.id, contractId: id })
      return updated
    }),
  'Contract',
)
for (const op of ['cancel', 'terminate'] as const)
  route(
    'post',
    '/contracts/:id/' + op,
    'login',
    op === 'cancel' ? '取消未签约合同' : '终止已签约合同',
    reasonInput,
    ({ user, id, input }) =>
      transaction(async (tx) => {
        const { c, peer } = await participant(tx, user, id, true)
        const result = await contractMove(tx, user.id, c, op === 'cancel' ? 'cancelled' : 'terminated', {
          endReason: input.reason,
          endedAt: new Date(),
        })
        if (op === 'cancel') await applicationMove(tx, user.id, c.application, 'cancelled', input.reason)
        await notify(tx, peer, 'contract.' + op, { contractId: id, applicationId: c.applicationId })
        return result
      }),
    'Contract',
  )
route(
  'post',
  '/me/contracts/:id/photos',
  'student',
  '追加不可修改的入住或退租照片',
  leasePhotos,
  ({ id, user, input }) =>
    transaction(async (tx) => {
      const { c, isStudent } = await participant(tx, user, id, true)
      allow(isStudent)
      conflict(['signed', 'terminated'].includes(c.status))
      await owned(
        tx,
        user.id,
        input.items.map((x) => x.fileKey),
        'evidence',
        true,
      )
      const result = await tx.leasePhoto.createMany({
        data: input.items.map((x) => ({ ...x, contractId: id, phase: input.phase })),
      })
      await audit(tx, user.id, 'lease.photos', 'contract', id, undefined, {
        count: result.count,
        phase: input.phase,
      })
      return result
    }),
  'Count',
)
async function reveal(tx: Tx, contractId: string, agentId: string, now: Date) {
  const rows = await tx.review.findMany({ where: { contractId }, orderBy: { createdAt: 'asc' } })
  if (rows.length < 2 && (!rows[0] || +rows[0].createdAt > +now - 14 * day)) return 0
  const hit = await tx.review.updateMany({
    where: { contractId, revealedAt: null },
    data: { revealedAt: now },
  })
  if (hit.count) {
    await audit(tx, null, 'reviews.reveal', 'contract', contractId, undefined, { count: hit.count })
    await reputation(tx, agentId)
  }
  return hit.count
}
export async function publishReviews(now = new Date()) {
  const due = await db.review.findMany({
    where: { revealedAt: null, createdAt: { lte: new Date(+now - 14 * day) } },
    select: { contractId: true, contract: { select: { application: { select: { agentId: true } } } } },
  })
  let revealed = 0
  for (const row of due)
    revealed += await transaction(async (tx) => {
      const agentId = row.contract.application.agentId
      await lock(tx, 'agent:' + agentId)
      return reveal(tx, row.contractId, agentId, now)
    })
  return revealed
}
route(
  'post',
  '/contracts/:id/reviews',
  'login',
  '提交双盲评价',
  reviewInput,
  ({ user, id, input }) =>
    transaction(async (tx) => {
      const { c, peer } = await participant(tx, user, id, true)
      conflict(['signed', 'terminated'].includes(c.status))
      const review = await tx.review.create({
        data: { contractId: id, reviewerId: user.id, revieweeId: peer, ...input },
      })
      await audit(tx, user.id, 'review.submit', 'review', review.id)
      await reveal(tx, id, c.application.agentId, new Date())
      return tx.review.findUniqueOrThrow({ where: { id: review.id } })
    }),
  'Review',
)
