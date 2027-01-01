import type { Server } from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'
import { messageInput, empty, page, uuid, readInput } from '@iesora/shared'
import { db } from './db.js'
import { authenticate } from './security.js'
import { config } from './config.js'
import { route } from './http.js'
import {
  allow,
  brief,
  cardAgent,
  cardUser,
  found,
  lock,
  newest,
  notify,
  pageArgs,
  pageResult,
  transaction,
  type Actor,
  type Tx,
} from './core.js'
import { moveInquiry } from './inquiries.js'
import { owned } from './files.js'

const sockets = new Map<WebSocket, { id: string; credential: string }>()
export function attachSockets(server: Server) {
  const ws = new WebSocketServer({ server, path: '/api/v1/ws', maxPayload: 4096, perMessageDeflate: false })
  ws.on('connection', (socket, request) => {
    if (request.headers.origin && !config.origins.includes(request.headers.origin)) {
      socket.close(1008)
      return
    }
    let timer = setTimeout(() => socket.close(1008), 5000)
    socket.once('message', async (raw) => {
      try {
        const { accessToken } = JSON.parse(raw.toString())
        const session = await authenticate(accessToken)
        if (socket.readyState !== WebSocket.OPEN) return
        clearTimeout(timer)
        sockets.set(socket, { id: session.user.id, credential: accessToken })
        timer = setTimeout(() => socket.close(4001), Math.max(1, session.expiresAt - Date.now()))
        socket.send(JSON.stringify({ type: 'ready' }))
      } catch {
        socket.close(1008)
      }
    })
    socket.on('error', () => socket.terminate())
    socket.on('close', () => {
      clearTimeout(timer)
      sockets.delete(socket)
    })
  })
  return ws
}
export async function broadcast(threadId: string, ids: string[]) {
  for (const [socket, session] of sockets) {
    if (socket.readyState !== WebSocket.OPEN || !ids.includes(session.id)) continue
    try {
      const current = await authenticate(session.credential)
      await threadFor(db, threadId, current.user)
      socket.send(JSON.stringify({ type: 'message', threadId }))
    } catch {
      socket.close(1008)
    }
  }
}
export async function threadFor(tx: Tx, threadId: string, user: Actor) {
  const row = found(
    await tx.inquiry.findUnique({ where: { threadId }, include: { agent: { select: { userId: true } } } }),
  )
  allow(
    row.studentId === user.id ||
      (user.role === 'agent' && user.agent?.verifyStatus === 'approved' && row.agentId === user.agent.id),
  )
  return row
}
route(
  'get',
  '/threads',
  'login',
  '我的会话和未读消息数',
  page,
  async ({ input, user }) => {
    const agentId = user.role === 'agent' && user.agent?.verifyStatus === 'approved' ? user.agent.id : null
    const data = await db.thread.findMany({
      where: { inquiry: { OR: [{ studentId: user.id }, ...(agentId ? [{ agentId }] : [])] } },
      ...pageArgs(input),
      orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
      include: {
        inquiry: {
          select: {
            id: true,
            student: { select: cardUser },
            agent: { select: cardAgent },
            property: { select: brief },
          },
        },
        messages: { take: 1, orderBy: newest },
        _count: { select: { messages: { where: { senderId: { not: user.id }, readAt: null } } } },
      },
    })
    return pageResult(
      data.map(({ _count, ...r }) => ({ ...r, unreadCount: _count.messages })),
      input,
    )
  },
  'Thread[]',
)
route(
  'get',
  '/threads/:id/messages',
  'login',
  '消息历史和增量同步',
  page.extend({ afterId: uuid.optional() }),
  async ({ id, user, input }) => {
    await threadFor(db, id, user)
    const cursor = input.cursor ?? input.afterId
    if (cursor) found(await db.message.findFirst({ where: { threadId: id, id: cursor } }))
    const list = await db.message.findMany({
      where: { threadId: id },
      ...pageArgs({ ...input, cursor }),
      orderBy: input.afterId ? [{ createdAt: 'asc' }, { id: 'asc' }] : newest,
    })
    const result = pageResult(list, input)
    if (!input.afterId) result.items.reverse()
    return result
  },
  'Message[]',
)
route(
  'post',
  '/threads/:id/messages',
  'login',
  '发送文字或私有图片',
  messageInput,
  async ({ user, id, input }) => {
    const { message, ids } = await transaction(async (tx) => {
      const member = await threadFor(tx, id, user)
      await lock(tx, 'agent:' + member.agentId)
      const q = await threadFor(tx, id, user)
      if (input.type === 'image') await owned(tx, user.id, [input.fileKey], 'chat', true)
      const senderId = user.id
      const message = await tx.message.create({ data: { threadId: id, senderId, ...input } })
      await tx.thread.update({ where: { id }, data: { lastMessageAt: message.createdAt } })
      if (q.agent.userId === senderId && q.status === 'new') await moveInquiry(tx, q, 'contacted', user.id)
      const recipient = q.studentId === senderId ? q.agent.userId : q.studentId
      await notify(tx, recipient, 'message', { threadId: id, messageId: message.id })
      return { message, ids: [senderId, recipient] }
    })
    void broadcast(id, ids)
    return message
  },
  'Message',
)
route('post', '/threads/:id/read', 'login', '标记收到的消息为已读', empty, async ({ user, id }) => {
  const member = await threadFor(db, id, user)
  const changed = await db.message.updateMany({
    where: { threadId: id, senderId: { not: user.id }, readAt: null },
    data: { readAt: new Date() },
  })
  if (changed.count)
    void broadcast(id, [member.studentId === user.id ? member.agent.userId : member.studentId])
  await db.notification.updateMany({
    where: { userId: user.id, readAt: null, type: 'message', params: { path: ['threadId'], equals: id } },
    data: { readAt: new Date() },
  })
})
route(
  'get',
  '/notifications',
  'login',
  '站内通知',
  page,
  async ({ user, input }) =>
    pageResult(await db.notification.findMany({ where: { userId: user.id }, ...pageArgs(input) }), input),
  'Notification[]',
)
route(
  'get',
  '/notifications/unread-count',
  'login',
  '未读通知数',
  empty,
  async ({ user }) => ({
    count: await db.notification.count({ where: { userId: user.id, readAt: null } }),
  }),
  'Count',
)
route('post', '/notifications/read', 'login', '按编号或全部已读', readInput, async ({ user, input }) => {
  const ids = 'ids' in input ? [...new Set(input.ids)] : undefined
  if (ids)
    allow((await db.notification.count({ where: { id: { in: ids }, userId: user.id } })) === ids.length)
  await db.notification.updateMany({
    where: { userId: user.id, id: ids ? { in: ids } : undefined, readAt: null },
    data: { readAt: new Date() },
  })
})
