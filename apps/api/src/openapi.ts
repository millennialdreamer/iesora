import { Prisma } from '@prisma/client'
import { zodToJsonSchema } from 'zod-to-json-schema'
import { contact, settingsInput, slots } from '@iesora/shared'
import { registry, type Definition } from './http.js'

type Schema = Record<string, unknown>
const str = { type: 'string' },
  integer = { type: 'integer' },
  bool = { type: 'boolean' },
  date = { ...str, format: 'date-time' },
  uuid = { ...str, format: 'uuid' }
const object = (properties: Schema, required = Object.keys(properties)) => ({
  type: 'object',
  properties,
  ...(required.length ? { required } : {}),
})
const dict = (additionalProperties: Schema) => ({ type: 'object', additionalProperties })
const array = (items: Schema) => ({ type: 'array', items })
const ref = (name: string) => ({ $ref: '#/components/schemas/' + name })
const json = (schema: Schema) => ({ 'application/json': { schema } })
const schemaOf = (schema: Definition['schema']) =>
  zodToJsonSchema(schema, { target: 'openApi3', $refStrategy: 'none' }) as Schema
const tripShape = object(
  {
    minutes: integer,
    rail: object({
      minutes: integer,
      transfers: integer,
      walkMin: integer,
      legs: array(object({ line: str, from: str, to: str })),
      estimated: bool,
    }),
  },
  ['minutes'],
)
const nullable = (schema: Schema) => ({ ...schema, nullable: true })
const properties = (name: string, only?: string[]) => {
  const model = Prisma.dmmf.datamodel.models.find((m) => m.name === name)
  if (!model) throw Error('Missing Prisma model ' + name)
  const result: Schema = {}
  for (const f of model.fields) {
    if (f.kind === 'object' || (only && !only.includes(f.name))) continue
    const enumeration = Prisma.dmmf.datamodel.enums.find((e) => e.name === f.type)
    const id = f.name === 'id' || f.name.endsWith('Id') || f.name.endsWith('Key') || f.name === 'uploadedBy'
    let value: Schema = enumeration
      ? { ...str, enum: enumeration.values.map((v) => v.name) }
      : f.type === 'String'
        ? id
          ? uuid
          : str
        : f.type === 'DateTime'
          ? date
          : f.type === 'Boolean'
            ? bool
            : f.type === 'Json'
              ? {}
              : ['Float', 'Decimal'].includes(f.type)
                ? { type: 'number' }
                : integer
    if (f.isList) value = array(value)
    result[f.name] = f.isRequired ? value : nullable(value)
  }
  return result
}
function responses(): Record<string, Schema> {
  const pg: Record<string, Schema> = {}
  for (const name of [
    'Station',
    'School',
    'PropertyStation',
    'PropertyPhoto',
    'CostItem',
    'Inquiry',
    'InquiryClaim',
    'Viewing',
    'ContractApplication',
    'Contract',
    'ContractFile',
    'LeasePhoto',
    'Review',
    'AgentStatement',
    'StatementLine',
    'PartnerAgreement',
    'Report',
    'Alert',
    'Thread',
    'Message',
    'Notification',
    'AuditLog',
  ]) {
    pg[name] = object(properties(name), ['id'])
  }
  const sharedAgent = properties('Agent', [
    'id',
    'company',
    'licenseNo',
    'rating',
    'creditScore',
    'replyMinutes',
    'reviewCount',
    'dealCount',
  ])
  const brief = {
    property: ref('PropertyBrief'),
    agent: ref('Agent'),
    student: object({ id: uuid, nickname: str }),
  }
  const publicFields = { nickname: str, avatarUrl: nullable(str), joinedAt: date }
  const user = {
    ...publicFields,
    ...properties('User', [
      'id',
      'role',
      'nickname',
      'email',
      'phone',
      'avatarKey',
      'nationality',
      'locale',
      'schoolId',
      'status',
      'lastActiveAt',
      'onboarded',
    ]),
    birthDate: nullable({ ...str, format: 'date' }),
    contacts: array(schemaOf(contact)),
  }
  const listing = properties('Property')
  delete listing.i18nJson
  const pageKeys = { draft: dict({}), missingFields: array(str) }
  const costList = array(ref('CostItem'))
  const searchAlert = object({
    id: uuid,
    name: str,
    query: str,
    frequency: str,
    total: integer,
    fresh: integer,
  })
  return {
    ...pg,
    Success: object({ ok: bool }),
    Error: object({ error: object({ code: str, message: str, details: {} }, ['code', 'message']) }),
    CodeReceipt: object({ expiresInSec: { ...integer, example: 300 } }),
    PublicUser: object(publicFields),
    User: object(user, ['id', 'nickname', 'role', 'locale']),
    Login: object({ accessToken: str, user: ref('User'), isNewUser: bool }),
    Token: object({ accessToken: str }),
    UserResult: object({ user: ref('User') }),
    AgentPrivate: object(properties('Agent'), ['verifyStatus']),
    Agent: object({ ...sharedAgent, verified: bool, activeListings: integer }, ['id', 'company']),
    Me: object({
      user: ref('User'),
      agent: { ...object(properties('Agent'), []), nullable: true },
      counts: object({
        favorites: integer,
        inquiries: integer,
        viewings: integer,
        applications: integer,
        unread: integer,
      }),
    }),
    Preferences: object({ notify: bool, privacy: bool }),
    Presigned: object({ fileKey: uuid, uploadUrl: str }),
    FileReceipt: object({ fileKey: uuid, url: str, thumbnailUrl: str }, ['fileKey']),
    FileUrl: object({ url: str, expiresInSec: { ...integer, example: 300 } }),
    School: object({ ...properties('School'), propertyCount: integer }, ['id', 'nameJa']),
    PropertyStation: object({ ...properties('PropertyStation'), station: ref('Station') }, [
      'stationId',
      'walkMin',
    ]),
    PropertyPhoto: object({ ...properties('PropertyPhoto'), url: str, thumbnailUrl: str, stagedUrl: str }, [
      'fileKey',
      'sort',
    ]),
    PropertyBrief: object(
      properties('Property', ['id', 'title', 'art', 'rent', 'mgmtFee', 'layout', 'status']),
      ['id', 'title'],
    ),
    Property: {
      description: '公开响应省略 addressFull、下架及驳回原因、内部备注和审核标志。初期费用按明细相加。',
      ...object(
        {
          ...listing,
          agent: ref('Agent'),
          firstSchool: ref('School'),
          school: str,
          walkMin: integer,
          nearestStation: str,
          monthly: integer,
          initialTotal: integer,
          unconfirmedCount: integer,
          stations: array(ref('PropertyStation')),
          photos: array(ref('PropertyPhoto')),
          roomEvidence: {
            type: 'object',
            description: '可选。由公开缩略图自动推测的隔断、色彩和采光区域，不能用作实测依据。',
            properties: {
              plan: {
                type: 'object',
                properties: {
                  aspect: { type: 'number' },
                  cuts: array({ type: 'object' }),
                  marks: array({ type: 'object' }),
                },
              },
              ...Object.fromEntries(
                ['room', 'living', 'bed', 'kitchen', 'bath'].map((k) => [
                  k,
                  {
                    type: 'object',
                    properties: {
                      wall: str,
                      floor: str,
                      bright: { type: 'number' },
                      width: { type: 'number' },
                      plate: { type: 'number' },
                      edges: integer,
                      panes: integer,
                      sill: { type: 'number' },
                      paper: str,
                      trim: str,
                      grain: str,
                      zone: str,
                      trees: bool,
                    },
                  },
                ]),
              ),
              balcony: { type: 'object', properties: { rail: str, floor: str, trim: str } },
            },
          },
          commute: object({ meters: integer, walkMin: integer, estimated: bool }),
          trip: tripShape,
          trip2: tripShape,
          yearAverage: integer,
          savings: integer,
        },
        ['id', 'title', 'rent', 'mgmtFee', 'status'],
      ),
    },
    Inventory: object({
      items: array(
        object(
          {
            ...listing,
            initialTotal: integer,
            unconfirmedCount: integer,
            yearAverage: integer,
            savings: integer,
            stations: array(object({ stationId: uuid, line: str, sort: integer, walkMin: integer })),
            photos: array(ref('PropertyPhoto')),
          },
          ['id', 'agentId', 'stations'],
        ),
      ),
      agents: array(ref('Agent')),
      stations: array(ref('Station')),
      schools: array(ref('School')),
    }),
    ArchivedFavorites: object({
      items: array(object({ propertyId: uuid, createdAt: date, monthly: nullable(integer) })),
    }),
    PropertyDetail: object({
      property: ref('Property'),
      agent: ref('Agent'),
      costs: ref('Costs'),
      isFavorite: bool,
    }),
    Around: object(
      {
        places: array(
          object(
            {
              kind: str,
              name: str,
              lat: { type: 'number' },
              lng: { type: 'number' },
              walkMin: integer,
              allDay: bool,
            },
            ['kind', 'name', 'lat', 'lng', 'walkMin'],
          ),
        ),
        flood: { ...integer, minimum: 0, maximum: 6 },
      },
      ['places'],
    ),
    Roommates: object({
      school: nullable(str),
      verified: bool,
      mine: nullable(ref('RoommateCard')),
      items: array(ref('RoommateCard')),
    }),
    RoommateCard: object({
      id: uuid,
      nickname: str,
      budgetMax: integer,
      moveIn: nullable(str),
      area: str,
      habits: array(str),
      about: str,
      contact: nullable(str),
      active: bool,
      hello: nullable(str),
      text: nullable(str),
    }),
    SearchAlert: searchAlert,
    SearchAlerts: object({ items: array(ref('SearchAlert')) }),
    AlertChannel: object({
      channel: str,
      available: array(str),
      hasEmail: bool,
      line: object({ linked: bool, addUrl: nullable(str), code: nullable(str) }),
    }),
    SharedRef: object({ id: uuid }),
    SharedBriefs: object({
      items: array(
        object({
          id: uuid,
          title: str,
          updatedAt: date,
          homes: integer,
          people: integer,
          propertyIds: array(uuid),
        }),
      ),
    }),
    SharedList: object({
      id: uuid,
      title: str,
      owner: str,
      updatedAt: date,
      items: array(object({ id: uuid, title: str, property: nullable(ref('Property')) })),
      notes: array(
        object({
          id: uuid,
          propertyId: uuid,
          author: str,
          stars: integer,
          text: nullable(str),
          updatedAt: date,
        }),
      ),
    }),
    Costs: object({ items: costList, total: integer, unconfirmed: costList }),
    Facets: object({ areas: dict(integer), layouts: dict(integer), tags: dict(integer) }),
    FavoriteResult: object({ isFavorite: bool }),
    Extraction: object({
      ...pageKeys,
      source: { ...str, enum: ['ai', 'rules', 'none'] },
      duplicates: array(dict({})),
      remainingToday: integer,
    }),
    Duplicate: object(pageKeys),
    CsvResult: object({
      rows: array(
        object({ line: integer, ok: bool, propertyId: uuid, errors: array(str), warnings: array(str) }, [
          'line',
          'ok',
          'errors',
          'warnings',
        ]),
      ),
    }),
    Inquiry: object(
      {
        ...properties('Inquiry'),
        ...brief,
        awaitingTenant: {
          ...bool,
          description: '中介已登记成约，等待租客确认。此时原咨询状态不变，不生成服务费。',
        },
        markedSignedAt: nullable({ ...date, description: '中介填报的签约时间' }),
        markedRent: nullable({ ...integer, description: '中介填报的月租（日元）' }),
        signedAt: nullable({ ...date, description: '租客首次确认的时间，按东京时间切分成约月份' }),
        contact: nullable(schemaOf(contact)),
        thread: object({ messages: array(ref('Message')) }),
      },
      ['id', 'no', 'threadId', 'status', 'awaitingTenant'],
    ),
    InquiryReceipt: object({ inquiry: ref('Inquiry'), threadId: uuid }),
    InquiryResult: object({ inquiry: ref('Inquiry') }),
    Thread: object(
      {
        ...properties('Thread'),
        inquiry: object({ id: uuid, ...brief }),
        messages: array(ref('Message')),
        unreadCount: integer,
      },
      ['id', 'messages'],
    ),
    Viewing: object(
      {
        ...properties('Viewing'),
        ...brief,
        candidateSlots: schemaOf(slots),
        confirmedSlot: nullable(schemaOf(slots.element)),
      },
      ['id', 'inquiryId', 'candidateSlots', 'status'],
    ),
    ReviewedOffer: object(
      {
        rent: integer,
        mgmtFee: integer,
        costs: ref('Costs'),
        version: str,
        quoteId: uuid,
        startDate: str,
        overseas: str,
        note: str,
      },
      ['rent', 'mgmtFee', 'costs', 'version'],
    ),
    ThreadActivity: object({
      inquiry: object({ id: uuid, ...brief }),
      readThrough: nullable(date),
      viewing: nullable(ref('Viewing')),
      application: nullable(ref('ContractApplication')),
    }),
    ViewingResult: object({ viewing: ref('Viewing') }),
    Count: object({ count: integer }),
    ContractApplication: object(
      {
        ...properties('ContractApplication'),
        ...brief,
        contract: nullable(object(properties('Contract', ['id', 'status', 'version']))),
      },
      ['id', 'status'],
    ),
    ApplicationResult: object({ application: ref('ContractApplication'), contract: ref('Contract') }, [
      'application',
    ]),
    Contract: object({ ...properties('Contract'), application: ref('ContractApplication') }, [
      'id',
      'version',
      'status',
    ]),
    ContractDetail: object({
      contract: ref('Contract'),
      costs: ref('Costs'),
      files: array(ref('ContractFile')),
      photos: array(ref('LeasePhoto')),
      reviews: array(ref('Review')),
    }),
    AgentStatement: object({ ...properties('AgentStatement'), agent: ref('Agent') }, [
      'id',
      'agentId',
      'month',
      'status',
      'amount',
      'dealCount',
      'inquiryCount',
    ]),
    StatementLine: object(
      {
        ...properties('StatementLine'),
        inquiry: object(
          {
            ...properties('Inquiry', ['no', 'propertySnapshot', 'signedAt', 'createdAt']),
            fee: nullable(object(properties('ServiceFee', ['rateBp', 'monthlyRent', 'reversedAt']))),
          },
          [],
        ),
      },
      ['id', 'inquiryId', 'kind', 'amount'],
    ),
    StatementDetail: object({ statement: ref('AgentStatement'), lines: array(ref('StatementLine')) }),
    PartnerOverview: object({
      liveListings: integer,
      inquiries: integer,
      signed: integer,
      conversionRate: { ...integer, description: '基点，10000 代表 100%' },
      pendingStatements: integer,
      creditScore: integer,
      creditBreakdown: array(object({ code: str, count: integer, points: integer, delta: integer })),
    }),
    AdminOverview: object({
      liveListings: integer,
      inquiries: integer,
      signed: integer,
      pending: dict(integer),
    }),
    Features: schemaOf(settingsInput.shape.features),
    Settings: schemaOf(settingsInput),
    Dictionary: dict(str),
    Translation: object({ text: str, cached: bool }),
    Share: object({ title: str, image: str }),
  }
}

function responseType(name: string) {
  if (!name.endsWith('[]')) return ref(name)
  return object({ items: array(ref(name.slice(0, -2))), nextCursor: nullable(uuid), total: integer }, [
    'items',
    'nextCursor',
  ])
}
const errors = Object.fromEntries(
  Object.entries({
    '401': '未登录、凭证过期或验证码无效',
    '403': '角色或资源权限不足',
    '404': '未找到资源或功能关闭',
    '409': '状态、版本或幂等键冲突',
    '422': '校验失败',
    '429': '操作频繁',
    '503': '服务尚未配置',
  }).map(([code, description]) => [code, { description, content: json(ref('Error')) }]),
)
const failures = Object.fromEntries(
  Object.keys(errors).map((code) => [code, { $ref: '#/components/responses/' + code }]),
)
const parameter = (name: string, location: string, schema: Schema, required = true) => ({
  name,
  in: location,
  schema,
  required,
})
function operation(d: Definition) {
  const input = schemaOf(d.schema)
  const fields = (input.properties ?? {}) as Record<string, Schema>
  const params = Array.from(d.path.matchAll(/:(\w+)/g), (m) =>
    parameter(m[1]!, 'path', m[1] === 'locale' ? str : uuid),
  )
  if (d.method === 'get') {
    for (const [name, schema] of Object.entries(fields))
      params.push(
        parameter(name, 'query', schema, !!(input.required as string[] | undefined)?.includes(name)),
      )
  }
  if (/^\/properties\/:id\/(inquiries|viewings|applications)$/.test(d.path) && d.method === 'post')
    params.push(
      parameter(
        'Idempotency-Key',
        'header',
        {
          ...str,
          minLength: 1,
          maxLength: 160,
          description: '同用户相同请求返回原结果，换参数复用返回 409',
        },
        false,
      ),
    )
  if (d.path === '/me/inquiries/:id/outcome')
    params.push(
      parameter(
        'X-Inquiry-Version',
        'header',
        {
          ...date,
          description: '传入界面显示的咨询 updatedAt 原值。若已更新，返回 409，需重新核对后提交。',
        },
        false,
      ),
    )
  const translations = d.path === '/i18n/:locale'
  if (translations) params.push(parameter('If-None-Match', 'header', str, false))
  const body = d.method !== 'get' && (Object.keys(fields).length || input.oneOf || input.anyOf)
  const security =
    d.permission === 'public'
      ? []
      : d.permission === 'refresh'
        ? [{ refreshCookie: [] }]
        : [{ bearerAuth: [] }]
  const id = d.method + d.path.replace(/[-/:]+(\w)/g, (_, c: string) => c.toUpperCase())
  return {
    operationId: id,
    summary: d.summary,
    tags: [d.path.split('/')[1]],
    'x-role': d.permission,
    security,
    ...(params.length ? { parameters: params } : {}),
    ...(body
      ? {
          requestBody: { required: !!(input.required || input.oneOf || input.anyOf), content: json(input) },
        }
      : {}),
    responses: {
      '200': {
        description: '成功',
        content: json(responseType(d.response)),
        ...(translations ? { headers: { ETag: { schema: str } } } : {}),
      },
      ...(translations ? { '304': { description: '使用已有词典' } } : {}),
      ...failures,
    },
  }
}
export function openApi() {
  const paths: Record<string, Record<string, unknown>> = {}
  for (const d of registry) {
    const path = d.path.replace(/:(\w+)/g, '{$1}')
    const group = (paths[path] ??= {})
    if (group[d.method]) throw Error('Duplicate route ' + d.method + ' ' + path)
    group[d.method] = operation(d)
  }
  const ok = { description: '成功', content: json(ref('Success')) }
  const binary = { type: 'string', format: 'binary' }
  const supported = (types: string[]) => Object.fromEntries(types.map((k) => [k, { schema: binary }]))
  const image = { description: 'WebP 图像', content: supported(['image/webp']) }
  const fileKey = parameter('fileKey', 'path', uuid)
  const signed = (scope: string) => [
    fileKey,
    parameter('scope', 'query', { ...str, enum: [scope] }),
    parameter('expires', 'query', { type: 'integer', format: 'int64' }),
    parameter('signature', 'query', str),
  ]
  paths['/objects/{fileKey}'] = {
    put: {
      summary: '按预签名 URL 直传原始字节，Content-Type 和长度须匹配',
      parameters: signed('put'),
      requestBody: {
        required: true,
        content: supported(['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/csv']),
      },
      responses: { '200': ok, ...failures },
    },
    get: {
      summary: '私有文件临时下载，使用 /files/{fileKey}/url 返回的原地址',
      parameters: signed('read'),
      responses: {
        '200': {
          description: '私有文件',
          content: supported(['image/webp', 'application/pdf', 'text/csv']),
        },
        ...failures,
      },
    },
  }
  paths['/media/{fileKey}/{width}'] = {
    get: {
      summary: '公开图片',
      parameters: [fileKey, parameter('width', 'path', { ...str, enum: ['400', '1200'] })],
      responses: { '200': image, ...failures },
    },
  }
  paths['/properties/{id}/share.webp'] = {
    get: {
      summary: '房源分享图 1200 × 630',
      parameters: [parameter('id', 'path', uuid)],
      responses: { '200': image, ...failures },
    },
  }
  paths['/health'] = { get: { summary: '数据库连通性', responses: { '200': ok, ...failures } } }
  paths['/openapi.json'] = {
    get: {
      summary: '读取本机 API 说明',
      responses: { '200': { description: 'OpenAPI 3.0.3', content: json({ type: 'object' }) } },
    },
  }
  return {
    openapi: '3.0.3',
    info: {
      title: '住晴 Iesora API',
      version: '1.0.0',
      description:
        '金额为整数日元，比例使用基点。时间为 ISO 8601，按东京时间划分月份。x-role 为授权要求，agent 要求已通过审核，admin 要求两步验证。上传按返回 URL 直传二进制。P2 预留功能默认 404。',
    },
    servers: [{ url: '/api/v1' }],
    paths,
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: '有效期 15 分钟' },
        refreshCookie: {
          type: 'apiKey',
          in: 'cookie',
          name: 'iesora_refresh',
          description: '有效期 30 天，刷新后轮换 HttpOnly Cookie',
        },
      },
      schemas: responses(),
      responses: errors,
    },
    'x-websocket': {
      path: '/api/v1/ws',
      protocol:
        '5 秒内首帧发送 JSON {accessToken}，收到 ready 后监听 {type:message,threadId}，从会话接口拉取消息。掉线每 5 秒轮询。',
    },
  }
}
