# 接口规格 v1 · 原始产品需求

> 这是初始接口约定，保留当时的字段和优先级以便追溯。手工成约以最终确认规则为准。中介标记后等待租客在「我的咨询」或回访中确认，才计入一次。租客确认平台合同共用同一笔成交。实际路由和请求以 [OpenAPI](openapi.json)、[接手说明](../HANDOFF.md) 和代码为准。

P0 为第一版，P1 为第二阶段，P2 仅留开关和数据表，页面默认隐藏。金额以整数日元表示。以下保留原始规格正文。

## 0. 通用约定
- 前缀 /api/v1，JSON，字段用 camelCase。数据库用 snake_case。
- id 一律用 uuid，不对外暴露自增编号，图片地址里也不带用户 id。
- 金额是整数日元；比例用基点（3000 = 30%）；时间存 UTC、用 ISO 8601，按 Asia/Tokyo 显示和按月切分。
- 列表返回 { items, nextCursor, total? }，参数 cursor、limit（默认 20，最大 50）。
- 错误返回 { error: { code, message, details? } }。401 未登录，403 无权限，404 不存在，409 状态冲突，422 校验失败，429 太频繁。
- 权限标记：公开 / 登录 / 租客 / 中介 / 管理。「中介」指 agent.verifyStatus = approved。所有接口都要校验资源归属，不能只靠前端隐藏。
- 创建咨询、预约、申请的接口支持 Idempotency-Key 请求头。
- 状态变化只能走专门的动作接口，写入 AuditLog，不允许直接 PATCH status。
- 图片用预签名地址直传对象存储，不走 base64。服务端生成 400px 和 1200px 两种 WebP，去掉拍摄位置信息。
- 浏览全部公开，到咨询、预约、收藏时才要求登录，登录后回到原页面（returnTo 只接受站内路径）。

## 1. 页面路由
### 租客端
| 路径 | 作用 | 级别 |
|---|---|---|
| / | 首页：搜索入口、热门学校、最新房源 | P0 |
| /rent | 房源列表，筛选条件写进网址 | P0 |
| /rent/:propertyId | 房源详情，独立标题和分享图 | P0 |
| /schools | 学校目录和搜索 | P0 |
| /schools/:schoolId | 学校周边房源，列表和地图切换 | P0 |
| /agents | 中介榜，成交数为 0 的不上榜 | P1 |
| /agents/:agentId | 中介主页：免许番号、评分、在架房源 | P0 |
| /rent/:propertyId/costs | 只看费用，页面上没有提交按钮 | P0 |
| /rent/:propertyId/apply | 提交入住申请 | P1 |
| /messages 、/messages/:threadId | 会话列表、聊天 | P0 |
| /notifications | 通知 | P0 |
| /guide/:slug | 租房指南文章 | P1 |
| /terms 、/privacy 、/rental-statement | 条款、隐私、租房信息声明 | P0 |
### 我的
| 路径 | 作用 | 级别 |
|---|---|---|
| /me 、/me/edit | 概览、编辑资料 | P0 |
| /me/inquiries | 我的咨询，填写后续结果 | P0 |
| /me/viewings | 我的看房预约 | P0 |
| /me/favorites | 收藏 | P0 |
| /me/leases 、/me/leases/:applicationId | 申请、合同、入住和退租照片 | P1 |
| /me/reports | 我的举报 | P1 |
| /settings | 语言、通知、隐私、注销账号 | P0 |
### 认证
| 路径 | 作用 | 级别 |
|---|---|---|
| /login | 邮箱或手机验证码、Google | P0 |
| /onboarding | 补昵称、语言；国籍选填且不预选 | P0 |
| /agent/apply | 申请成为中介 | P0 |
### 中介端
| 路径 | 作用 | 级别 |
|---|---|---|
| /partner | 总览：在架数、咨询数、成约率、待确认对账单、信誉分 | P0 |
| /partner/properties | 房源管理、下架、标记已租 | P0 |
| /partner/properties/new 、/partner/properties/:id/edit | 发布、编辑 | P0 |
| /partner/properties/import | 贴文字、传图纸、CSV 导入 | P0 文字；P1 其余 |
| /partner/inquiries | 咨询台账 | P0 |
| /partner/viewings | 处理预约 | P0 |
| /partner/applications 、/partner/contracts/:id | 审申请、做合同 | P1 |
| /partner/statements 、/partner/statements/:id | 月度对账单、明细、异议 | P0 |
| /partner/agreements | 与平台的合作合同 | P1 |
### 管理后台
| 路径 | 作用 | 级别 |
|---|---|---|
| /admin | 指标和待办 | P0 |
| /admin/agents 、/admin/properties | 审核中介、审核房源 | P0 |
| /admin/inquiries 、/admin/alerts | 全部咨询、可疑跳单 | P0 |
| /admin/reports 、/admin/claims | 举报、虚假咨询申诉 | P0 |
| /admin/statements | 生成、发送、改状态 | P0 |
| /admin/settings | 功能开关和费率 | P0 |
### 预留（P2，开关关闭时返回 404）
/community、/market、/help、/events、/groups（社区、二手、互助、活动、群组）；/stays、/stays/:id、/me/stays、/host（民宿短租）；/wallet、/pay/result（支付）。

## 2. REST 接口
格式：方法 路径 [权限] 用途 | 请求 | 返回

### auth（P0）
- POST /auth/codes [公开] 发验证码 | channel: email|sms, destination | expiresInSec。同一目标 60 秒一次、每天 10 次
- POST /auth/verify [公开] 验证并登录，没账号就注册 | channel, destination, code, locale | accessToken, user, isNewUser
- POST /auth/google [公开] | idToken（服务端验证） | 同上
- POST /auth/refresh [刷新凭证 cookie] | 无 | accessToken
- POST /auth/logout 、POST /auth/logout-all [登录]
- 访问凭证 15 分钟，刷新凭证 30 天，放 httpOnly cookie 并轮换。验证码只存哈希，5 分钟失效，错 5 次作废。演示登录只能存在于开发环境，生产构建不得包含。

### user（P0）
- GET /me [登录] | user, agent?, counts
- PATCH /me | nickname, avatarKey, nationality?, birthDate?, locale, schoolId?, contacts[] | user
- GET /me/preferences 、PATCH /me/preferences | notify 开关, 隐私开关
- DELETE /me 注销：匿名化个人资料，保留对账必需的最少记录
- GET /users/:id [公开] | nickname, avatarUrl, joinedAt。不返回联系方式、生日、国籍

### file（P0）
- POST /files/presign [登录] | purpose: avatar|property|chat|contract|evidence|license, mime, size | fileKey, uploadUrl
- POST /files/:fileKey/complete [登录] 校验类型和大小，生成缩略图 | url（公开类）
- GET /files/:fileKey/url [有权限的人] 私有文件的 5 分钟临时地址
- 图片最大 8MB，PDF 最大 10MB。contract、evidence、license 永远私有。

### school、station（P0）
- GET /schools [公开] | q, type, prefecture, cursor | School[] 加 propertyCount。q 要同时匹配日文汉字、假名、中文简体和别名
- GET /schools/:id [公开]
- GET /schools/:id/properties [公开] | mode, sort, 其余同房源列表 | PropertyCard[] 加 commute
- GET /stations [公开] | q | Station[]

### property
- GET /properties [公开] P0 | area, stationId, schoolId, layouts[], rentMin, rentMax, sizeMin, walkMax, tags[], q, sort: recommended|rentAsc|walkAsc|newest | PropertyCard[]。租金筛选按月租加管理费算
- GET /properties/facets [公开] P0 | 同上 | 各区域、户型、标签的数量
- GET /properties/:id [公开] P0 | Property, costs, agent, isFavorite。同一访客 30 分钟内只记一次浏览
- GET /properties/:id/costs [公开] P0 | items[], total, unconfirmed[]
- POST /properties [中介] P0 | 第 4 节可写字段 | Property(draft)
- PATCH /properties/:id [本中介] P0
- POST /properties/:id/submit P0 提交审核
- POST /properties/:id/hide 、/rent-out P0 | reason: leased|withdrawn|listing_error|other, note?, inquiryId?。reason 必填，用来核对跳单
- POST /properties/:id/republish P0
- POST /properties/:id/confirm-available P0 确认还在租，更新 availabilityConfirmedAt
- POST /properties/:id/duplicate P1 同栋复制，清空楼层和租金
- DELETE /properties/:id P0 软删除
- GET /partner/properties [中介] P0 | status, cursor
- POST /partner/properties/extract [中介] P0 文字，P1 图片 | type: text|image, text?, fileKeys[]? | draft, missingFields[], source: ai|rules|none, duplicates[], remainingToday。只预填，不自动发布，不抓外部链接。AI 不可用时退回规则识别
- POST /partner/properties/import [中介] P1 | CSV fileKey，最多 200 行 | rows[]: line, ok, propertyId?, errors[], warnings[]

### favorite（P0）
- GET /me/favorites 、PUT /properties/:id/favorite 、DELETE /properties/:id/favorite [登录]

### inquiry（P0，核心）
- POST /properties/:id/inquiries [登录] | message?, contact? | inquiry, threadId。同一租客对同一房源已有未关闭的咨询时，返回原来那条
- GET /me/inquiries [租客]
- POST /me/inquiries/:id/outcome [租客] | outcome: looking|signed|none, bypassReported: boolean, note? | inquiry
- GET /partner/inquiries [中介] | status, month, propertyId | Inquiry[]。租客联系方式只在租客主动填写后显示
- POST /partner/inquiries/:id/status [中介] | status: contacted|viewing|lost|closed, note?
- POST /partner/inquiries/:id/mark-signed [中介] | signedAt, monthlyRent
- POST /partner/inquiries/:id/claims [中介] 申诉虚假咨询 | reason（至少 2 个字）

### message、notification（P0）
- GET /threads 、GET /threads/:id/messages?afterId= 、POST /threads/:id/messages | type: text|image, body?, fileKey?
- POST /threads/:id/read
- 新消息用 WebSocket 推送，断线时退回 5 秒轮询。聊天页固定显示「不要在签约前私下转账」。
- GET /notifications 、GET /notifications/unread-count 、POST /notifications/read | ids[] 或 all

### viewing（P0）
- POST /properties/:id/viewings [登录] | mode: onsite|online, candidateSlots[1..3]: {startAt,endAt}, contact: {method: phone|email|wechat|line, value}, note? | viewing。只能选明天起 14 天内
- GET /me/viewings 、GET /partner/viewings
- POST /partner/viewings/:id/confirm [中介] | slotIndex, meetingPlace? | 同时把咨询改成 viewing
- POST /partner/viewings/:id/propose [中介] 都不合适时另提时间 | slots[1..3]
- POST /me/viewings/:id/accept [租客] | slotIndex
- POST /viewings/:id/cancel [双方] | reason
- POST /partner/viewings/:id/complete 、/no-show [中介]

### application、contract（P1）
- POST /properties/:id/applications [租客] | viewingId?, skipViewingReason?: overseas|other, desiredMoveInDate, occupants, message?。没有已确认的看房时必须填 skipViewingReason。同一房源只允许一份进行中的申请，用部分唯一索引保证，冲突返回 409
- GET /me/applications 、GET /partner/applications
- POST /partner/applications/:id/approve | 生成合同草稿
- POST /partner/applications/:id/reject | reason?
- POST /me/applications/:id/withdraw
- GET /contracts/:id [双方]
- PUT /partner/contracts/:id | costItems[], terms[], note, version | 每次保存 version 加 1，并清空双方确认
- POST /contracts/:id/files [双方] | fileKey。签约后只能追加
- POST /partner/contracts/:id/confirm | version，至少有一份合同文件
- POST /me/contracts/:id/confirm | version。version 不是最新就返回 409
- POST /contracts/:id/cancel 、/terminate | reason
- POST /me/contracts/:id/photos | phase: move_in|move_out, items[]: {fileKey, caption}。上传后不可改、不可删
- POST /contracts/:id/reviews | stars 1..5, body。双方都提交后，或满 14 天，才公开

### agent
- POST /agents/apply [登录] P0 | company, licenseNo, representative, phone, licenseFileKey, consent
- GET /me/agent [登录] P0 | 状态和驳回原因
- GET /agents 、GET /agents/:id [公开] P1 / P0 | company, licenseNo, rating, reviewCount, dealCount, creditScore, activeListings
- GET /partner/overview [中介] P0 | liveListings, inquiries, signed, conversionRate, pendingStatements, creditScore, creditBreakdown[]

### statement（P0）
- GET /partner/statements 、GET /partner/statements/:id [中介] | statement, lines[]
- POST /partner/statements/:id/confirm
- POST /partner/statements/:id/dispute | note 必填
- GET /partner/agreements 、POST /partner/agreements P1 | fileKey, startsOn, endsOn?, note?

### report（P0）
- POST /reports [登录] | targetType: agent|property|inquiry|message|user, targetId, reason: bypass|fake_listing|fraud|harassment|other, note, evidenceKeys[]
- GET /me/reports

### i18n
- GET /i18n/:locale [公开] P0 界面文案，带 ETag。zh、ja、en 起步，缺的键退回 en
- POST /translations [登录] P1 | targetType, targetId, field, targetLocale | text, cached。先查缓存，原文没变不重复翻译

### system、admin（P0）
- GET /system/features [公开] | 只返回前端需要的开关
- GET /admin/overview
- GET /admin/agents 、POST /admin/agents/:id/approve 、/reject 、/revoke | reason。撤销时自动下架其全部房源
- GET /admin/properties 、POST /admin/properties/:id/approve 、/reject | reason
- GET /admin/inquiries 、POST /admin/inquiries/:id/revoke-signed | reason ；GET /admin/alerts 、POST /admin/alerts/:id/resolve | result, note
- GET /admin/claims 、POST /admin/claims/:id/approve 、/reject | note
- GET /admin/reports 、POST /admin/reports/:id/investigate 、/resolve 、/dismiss | result, note
- POST /admin/statements/generate | month。重复执行不会产生重复账单
- POST /admin/statements/:id/send 、/regenerate 、/mark-invoiced 、/mark-paid 、/mark-overdue
- GET /admin/settings 、PATCH /admin/settings
- GET /admin/audit-logs
- 管理员必须开启两步验证。

### stay 民宿短租（P2，features.stays = false）
- GET /stays | city, checkIn, checkOut, guests, rooms, type, priceMin, priceMax, sort；GET /stays/:id ；GET /stays/:id/calendar | from, to
- POST /stays/:id/orders | checkIn, checkOut, rooms, guests, guestName, contact ；GET /me/stay-orders ；POST /stay-orders/:id/cancel 、/reschedule 、/review
- POST /stay-orders/:id/guest-registration 住客登记
- POST /hosts/apply | businessName, hostType, licenseNo, contact ；GET /host/overview
- POST /host/stays 、PATCH /host/stays/:id 、PUT /host/stays/:id/calendar | dates[]: {date, price, stock}
- POST /host/orders/:id/confirm 、/reject 、/complete ；POST /host/orders/check-in | checkInCode
- 库存用事务扣减，不能超卖。没有许可号的房东不能上架。支付只做桩。

## 3. 枚举和状态机
没列出的转换一律返回 409。
- Inquiry.status：new → contacted → viewing → signed。new、contacted、viewing 都可到 lost 或 closed，也可直接到 signed。lost 可改回 contacted。signed 只有管理员能撤销。
- Inquiry.userOutcome：pending、looking、signed、none。
- Claim.status：pending → approved / rejected。
- Viewing.status：requested → confirmed → completed / no_show；requested ⇄ rescheduling（中介另提时间，租客接受后到 confirmed）；requested、rescheduling、confirmed → cancelled。
- Application.status：pending → approved → completed；pending → rejected；pending、approved → withdrawn（租客）；approved → cancelled（合同取消）。
- Contract.status：draft → agent_confirmed → signed → terminated；draft、agent_confirmed → cancelled；agent_confirmed 被修改 → draft。signed 时在同一事务里完成：申请到 completed、房源到 rented、关联咨询到 signed、生成 ServiceFee。
- Property.status：draft → in_review → published / rejected；rejected → in_review；published → hidden / rented；hidden、rented → published；任意 → deleted。已发布的房源改了标题、租金、管理费、面积、车站、户型或照片，回到 in_review。
- Statement.status：generated → sent → confirmed / disputed；disputed → generated（重算）或 sent（维持原数）；confirmed → invoiced → paid；invoiced → overdue → paid。billing.enabled = false 时停在 confirmed，金额显示为 0。
- Agent.verifyStatus：none → pending → approved / rejected；rejected → pending；approved → revoked。
- Report.status：open → investigating → resolved / dismissed。
- StayOrder.status：pending → confirmed / rejected；confirmed → checked_in → completed；pending、confirmed → cancelled。

## 4. 字段字典
? 表示可空。所有表都有 id: uuid、createdAt、updatedAt。
- User：role(student|agent|admin), email?, phone?, googleSub?, nickname, avatarKey?, nationality?(ISO 两位), birthDate?(date，不能是未来，年龄要在 13 到 120 之间), locale, schoolId?, status(active|suspended|deleted), lastActiveAt
- UserContact：userId, method(phone|email|wechat|line), value
- Agent：userId, company, licenseNo, representative, phone, licenseFileKey, verifyStatus, rejectReason?, rating(decimal), reviewCount, dealCount, creditScore(int 0..100)
- School：nameJa, nameKana, nameZh, nameEn?, aliases(string[]), type(university|vocational|language), prefecture, city, lat, lng, nearestStationId?
- Station：nameJa, nameKana, nameZh, aliases(string[]), lines(string[]), lat, lng
- Property：agentId, title, buildingName?, prefecture, city, addressPublic(只到町丁目), addressFull(仅中介和管理员可见), lat, lng, layout(1R|1K|1DK|1LDK|2K|2DK|2LDK|3K|3DK|3LDK|other), sizeSqm(decimal 5..300), floor(int), totalFloors(int), orientation?, structure?(wood|light_steel|steel|rc|src), builtYear?(int), rent(int，至少 1000), mgmtFee(int), availableFrom?(date，空表示随时), tags(enum[]，1..8), description, sourceLocale, status, rejectReason?, delistReason?, viewCount, availabilityConfirmedAt, publishedAt?
- PropertyStation：propertyId, stationId, line, walkMin(int 1..60), sort
- PropertyPhoto：propertyId, fileKey, kind(photo|floorplan), sort
- Property.tags 取值：studentOk, foreignerOk, noGuarantor, overseasScreening, noKeyMoney, noDeposit, lowInitialCost, nearStation, freeInternet, furnished, autoLock, elevator, deliveryBox, cornerRoom, southFacing, newlyBuilt, separateBath, petsOk, sharingOk, womenOnly
- CostItem（房源和合同共用）：ownerType(property|contract), ownerId, code(firstRent|mgmtFee|deposit|keyMoney|agencyFee|guarantorFee|fireInsurance|keyExchange|other), months?(decimal), amount(int), label?(code 是 other 时必填), refundable(bool), confirmed(bool)
- Inquiry：no(可读编号), propertyId, studentId, agentId, threadId, status, contactedAt?, signedAt?, signedRent?, followupDueAt, followupSentAt?, userOutcome, userOutcomeAt?, bypassReported(bool), claimStatus?(pending|approved|rejected), propertySnapshot(json，咨询当时的标题和租金)
- InquiryClaim：inquiryId, reason, status, adminNote?
- Viewing：inquiryId, propertyId, studentId, agentId, mode, candidateSlots(json), confirmedSlot?(json), contactMethod, contactValue, note?, meetingPlace?, status, cancelledBy?, cancelReason?
- ContractApplication：inquiryId, propertyId, studentId, agentId, viewingId?, skipViewingReason?, desiredMoveInDate, occupants(int), message?, status, decisionNote?
- Contract：applicationId, monthlyRent, mgmtFee, terms(json[]：code, value, note), note?, version(int), agentConfirmedAt?, tenantConfirmedAt?, signedAt?, status, endReason?。terms.code：renewalFee, moveOutCleaning, noticeMonths, pets, instruments, deductionRule, other
- ContractFile：contractId, fileKey, uploadedBy, version ；LeasePhoto：contractId, phase, fileKey, caption?, takenAt?
- Review：contractId, reviewerId, revieweeId, stars, body, revealedAt?
- ServiceFee：agentId, inquiryId(唯一), contractId?, monthlyRent, rateBp, amount, month, reversedAt?
- AgentStatement：agentId, month(YYYY-MM，与 agentId 联合唯一), inquiryCount, dealCount, amount, status, sentAt?, confirmedAt?, disputeNote?, paidAt?
- StatementLine：statementId, inquiryId, kind(inquiry|deal|reversal), amount
- PartnerAgreement：agentId, fileKey, startsOn, endsOn?, note?, uploadedBy
- Report：reporterId, targetType, targetId, reason, note?, evidenceKeys[], status, result?
- Alert：type(outcome_mismatch|bypass_reported|leased_without_deal), inquiryId?, propertyId?, agentId, status(open|resolved), note?
- Thread、Message：threadId, senderId, type, body?, fileKey?, readAt? ；Notification：userId, type, params(json), readAt?
- Favorite：userId, propertyId（联合唯一） ；Translation：targetType, targetId, field, targetLocale, sourceHash, text
- Setting：key, value(json), updatedBy ；AuditLog：actorId, action, targetType, targetId, before(json), after(json)
- Stay（P2）：hostId, title, type(minpaku|hotel|apartment|house), city, addressPublic, lat, lng, nightlyPrice, monthlyPrice?, cleaningFee, totalRooms, maxGuests, minNights, cancelPolicy, instantBook, amenities[], status ；StayOrder：stayId, userId, checkIn, checkOut, rooms, guests, amount, checkInCode, status

## 5. 计算和后台任务
- 初期费用：合计永远由 CostItem 相加，不允许手填总额。按月数填的项目，金额 = 月租 × 月数，四舍五入。没填的项目显示「向中介确认」，不能当成 0。
- 通勤：第一版用直线距离 × 1.3 估算路程，步行每分钟 80 米，界面标「约」。
- 回访：followupDueAt = 咨询时间 + settings.followupDays（默认 7 天）。每小时扫一次，到期且未结束的给租客发通知，回答「还在看」就再顺延 7 天，最多 3 次。
- 跳单预警，任一成立就建 Alert：租客说已签约但中介没标 signed；租客举报绕开平台；房源以 leased 下架但没有对应的 signed 咨询。Alert 只交给管理员判断，不自动处罚。
- 对账：每月 1 日按东京时间生成上月。inquiryCount 不含申诉通过的咨询。咨询变成 signed 时立即生成一条 ServiceFee（每条咨询最多一条，手动标记和合同签约不重复生成），月底只做汇总。金额 = 成约月租 × settings.serviceFeeRateBp ÷ 10000，四舍五入。撤销用 reversal 冲销，不删旧记录。
- 信誉分：从 60 开始，规则放在 settings，中介能看到每一项加减分。默认：成约 +2，五星评价 +1，24 小时内回复率高于 90% +5，举报查实 -15，跳单查实 -30，封顶 100、最低 0。
- 房源满 14 天没有 confirm-available，自动 hidden 并通知中介。
- settings 默认值：billing.enabled=false, serviceFeeRateBp=0, followupDays=7, features.community=false, features.stays=false, features.payment=false, features.cashback=false。

## 6. 验收
1. 搜「高田馬場」「高田马场」「たかだのばば」结果一致。
2. 完整走通：租客咨询 → 中介台账出现 → 预约并确认 → 标记成约 → 生成对账单 → 中介确认。
3. 把时间拨快 7 天，租客收到回访；选「已签约」而中介没标，后台出现预警。
4. 两个租客同时申请同一套房，只有一个成功，另一个收到 409。
5. 中介改过合同后，租客用旧 version 确认会失败。
6. 用中介 A 的账号读取或修改中介 B 的咨询、房源、对账单，全部返回 403 或 404。
7. 费用页没有提交按钮，合计等于各项之和。
8. 同一个月重复生成对账单，不出现重复账单和重复费用。
9. 没有日本手机号的用户能完成预约。
10. 生产构建里搜不到演示登录和测试账号。
为第 2 到 8 条写自动化测试。

## 7. 实施顺序
第一步：Prisma 模型、迁移、种子数据，packages/shared 里放枚举和 zod 校验。第二步：auth、property、school、file。第三步：inquiry、message、viewing。第四步：中介端、statement、admin。第五步：P1。每一步先跑通测试再继续，并输出 OpenAPI 文档。
