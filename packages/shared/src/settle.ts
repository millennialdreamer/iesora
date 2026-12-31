import type { Lang } from './domain.js'
import { pick } from './finderText.js'

type Three = readonly [string, string, string]
type Item = { key: string; title: Three; hint: Three }
const say = (x: Three, lang: Lang) => pick(lang)(...x)

/** What agencies and guarantor companies usually ask a foreign student for. */
const paperList: (Item & { abroad?: boolean; home?: boolean })[] = [
  {
    key: 'passport',
    title: ['护照', 'パスポート', 'Passport'],
    hint: ['照片页，四个角都拍到', '顔写真のページ全体', 'Photo page, all four corners visible'],
  },
  {
    key: 'residence',
    title: ['在留卡', '在留カード', 'Residence card'],
    hint: ['正反面都要', '表と裏の両方', 'Both sides'],
    home: true,
  },
  {
    key: 'coe',
    title: ['在留资格认定证明书', '在留資格認定証明書', 'Certificate of Eligibility'],
    hint: [
      '人还在国外时，用它代替在留卡',
      '来日前は在留カードの代わりに',
      'Used in place of a residence card before you arrive',
    ],
    abroad: true,
  },
  {
    key: 'enrol',
    title: ['在学证明或录取通知', '在学証明書・合格通知', 'Proof of enrolment or admission'],
    hint: [
      '学校窗口或证明机可以打印',
      '学校の窓口や発行機で',
      'From your school office or certificate machine',
    ],
  },
  {
    key: 'money',
    title: ['存款证明', '残高証明書', 'Bank balance statement'],
    hint: [
      '先问中介要多少、几个月内开的',
      '必要額と発行時期を確認',
      'Ask how much and how recent it must be',
    ],
  },
  {
    key: 'contact',
    title: ['紧急联系人', '緊急連絡先', 'Emergency contact'],
    hint: [
      '姓名、关系、电话。有的公司要求住在日本',
      '氏名・続柄・電話。国内在住を求められることも',
      'Name, relationship, phone. Some require a person in Japan',
    ],
  },
  {
    key: 'phone',
    title: ['日本手机号', '日本の電話番号', 'Japanese phone number'],
    hint: [
      '保证公司会打电话确认本人',
      '保証会社の本人確認に使います',
      'The guarantor company calls to confirm it is you',
    ],
    home: true,
  },
  {
    key: 'bank',
    title: ['日本银行账户', '日本の銀行口座', 'Japanese bank account'],
    hint: [
      '交房租要自动扣款时用到，可以入住后再办',
      '家賃の引き落としに。入居後でも可の場合あり',
      'For rent by direct debit. Often possible after moving in',
    ],
    home: true,
  },
]
export const papers = (abroad: boolean, lang: Lang) =>
  paperList
    .filter((p) => (abroad ? !p.home : !p.abroad))
    .map((p) => ({ key: p.key, title: say(p.title, lang), hint: say(p.hint, lang) }))

export type StepKey = 'ask' | 'view' | 'apply' | 'screen' | 'sign' | 'move'
const steps: { key: StepKey; title: Three; who: Three; time: Three }[] = [
  {
    key: 'ask',
    title: ['咨询', '問い合わせ', 'Ask'],
    who: ['你发消息，中介回复', 'あなたが送信、不動産会社が返信', 'You write, the agent answers'],
    time: ['当天到 2 天', '当日〜2日', 'Same day to 2 days'],
  },
  {
    key: 'view',
    title: ['看房', '内見', 'View'],
    who: [
      '中介定时间，你去看或视频看',
      '日程を決めて、現地かオンラインで',
      'Agent sets a time; go or join by video',
    ],
    time: ['2 到 7 天', '2〜7日', '2 to 7 days'],
  },
  {
    key: 'apply',
    title: ['申请', '申込み', 'Apply'],
    who: ['你交资料', 'あなたが書類を提出', 'You hand in papers'],
    time: ['1 天', '1日', '1 day'],
  },
  {
    key: 'screen',
    title: ['审查', '審査', 'Screening'],
    who: [
      '保证公司和房东审核，留意电话',
      '保証会社と貸主が審査。電話に注意',
      'Guarantor and landlord check. Answer your phone',
    ],
    time: ['3 到 7 天', '3〜7日', '3 to 7 days'],
  },
  {
    key: 'sign',
    title: ['签约付款', '契約・支払い', 'Sign and pay'],
    who: [
      '听完重要事项说明再签字、付款',
      '重要事項説明を聞いてから署名・支払い',
      'Hear the explanation of important matters, then sign and pay',
    ],
    time: ['3 到 7 天', '3〜7日', '3 to 7 days'],
  },
  {
    key: 'move',
    title: ['拿钥匙入住', '鍵の受け取り・入居', 'Get the keys'],
    who: ['进门先拍下每一处旧伤', '入ったらまず傷を撮影', 'Photograph every existing mark first'],
    time: ['合同开始那天', '契約開始日', 'On the lease start date'],
  },
]
export type Journey = {
  inquiries: { status: string }[]
  viewings: { status: string }[]
  applications: { status: string; contractStatus?: string | null }[]
}
/** Where the renter stands, judged only from what really happened on the platform. */
export function journey(j: Journey, lang: Lang) {
  const app = j.applications.find((a) => !['rejected', 'withdrawn'].includes(a.status))
  const contract = app?.contractStatus
  const done: Record<StepKey, boolean> = {
    ask: j.inquiries.length > 0,
    view: j.viewings.some((v) => v.status === 'completed') || !!app,
    apply: !!app,
    screen: app?.status === 'approved' || !!contract,
    sign: !!contract && ['active', 'ended', 'completed'].includes(contract),
    move: !!contract && ['ended', 'completed'].includes(contract),
  }
  const now = steps.find((s) => !done[s.key])?.key
  return steps.map((s) => ({
    key: s.key,
    title: say(s.title, lang),
    who: say(s.who, lang),
    time: say(s.time, lang),
    state: done[s.key] ? ('done' as const) : s.key === now ? ('now' as const) : ('next' as const),
  }))
}

/** `by` counts days from move-in; negative means before the day. */
const chores: (Item & { by: number; legal?: boolean })[] = [
  {
    key: 'power',
    by: -3,
    title: ['约好电和水', '電気・水道の申込み', 'Book electricity and water'],
    hint: [
      '网上或打电话，报住址和开始日',
      'ネットか電話で住所と開始日を伝える',
      'Online or by phone, with the address and start date',
    ],
  },
  {
    key: 'gas',
    by: -3,
    title: ['约人来开煤气', 'ガスの開栓予約', 'Book the gas visit'],
    hint: ['开煤气时你要在家', '開栓には立ち会いが必要', 'Someone must be home when it is turned on'],
  },
  {
    key: 'photo',
    by: 0,
    title: ['拍下墙、地板、水槽的旧伤', '傷や汚れを撮影', 'Photograph existing marks'],
    hint: [
      '带日期，发给中介留底，退房时用得上',
      '日付入りで不動産会社にも送る',
      'Dated, and sent to the agent. It matters when you leave',
    ],
  },
  {
    key: 'address',
    by: 14,
    legal: true,
    title: ['去区役所登记住址', '市区町村役所で住所の届け出', 'Register your address at the ward office'],
    hint: [
      '带在留卡和护照。搬进去后 14 天内',
      '在留カードとパスポートを持参。転入後14日以内',
      'Bring your residence card and passport. Within 14 days of moving in',
    ],
  },
  {
    key: 'health',
    by: 14,
    legal: true,
    title: ['加入国民健康保险', '国民健康保険の加入', 'Join National Health Insurance'],
    hint: [
      '和登记住址同一天办，问学生减免',
      '住所の届け出と同じ日に。減免も相談',
      'Same visit as your address. Ask about reductions',
    ],
  },
  {
    key: 'pension',
    by: 14,
    legal: true,
    title: ['年满 20 岁：国民年金', '20歳以上：国民年金', 'If 20 or older: National Pension'],
    hint: [
      '可以申请学生缴费特例，先不交',
      '学生納付特例を申請できます',
      'You can apply for the student payment deferral',
    ],
  },
  {
    key: 'bank',
    by: 14,
    title: ['银行、手机、学校改住址', '銀行・携帯・学校の住所変更', 'Update bank, phone and school'],
    hint: [
      '带上写了新住址的在留卡',
      '新住所が入った在留カードで',
      'Bring the card showing your new address',
    ],
  },
  {
    key: 'net',
    by: 14,
    title: ['装网', 'インターネットの申込み', 'Set up internet'],
    hint: [
      '先问楼里是不是已经有，拉线常要等几周',
      '建物に設備があるか確認。工事は数週間かかることも',
      'Ask if the building has it. New lines can take weeks',
    ],
  },
  {
    key: 'trash',
    by: 7,
    title: ['弄清倒垃圾的日子', 'ごみの日を確認', 'Learn the rubbish days'],
    hint: [
      '每个区不一样，楼下通常贴着',
      '地域ごとに違います。掲示を確認',
      'It differs by area. Look for the notice downstairs',
    ],
  },
]
export function settling(moveIn: string | undefined, lang: Lang, now = new Date()) {
  const start = moveIn ? Date.parse(moveIn + 'T00:00:00+09:00') : undefined
  return chores
    .map((c) => {
      const due = start === undefined ? undefined : new Date(start + c.by * 86400000)
      return {
        key: c.key,
        title: say(c.title, lang),
        hint: say(c.hint, lang),
        legal: !!c.legal,
        due: due && new Date(+due + 9 * 3600000).toISOString().slice(0, 10),
        left: due && Math.floor((+due - +now) / 86400000) + 1,
        by: c.by,
      }
    })
    .sort((a, b) => a.by - b.by)
}
export const settleSource = 'https://www.moj.go.jp/isa/applications/procedures/nyuukokukanri10_00021.html'

/** The same moment on the renter's own clock, or nothing if it matches Tokyo. */
export function localTime(
  iso: string,
  lang: Lang,
  zone = Intl.DateTimeFormat().resolvedOptions().timeZone,
) {
  const show = (timeZone: string) =>
    new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : lang === 'ja' ? 'ja-JP' : 'en-GB', {
      timeZone,
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(iso))
  const mine = show(zone)
  return mine === show('Asia/Tokyo')
    ? ''
    : pick(lang)('你那边是 ', 'お住まいの地域では ', 'Your time: ') + mine
}

/** Ready-made questions. What is sent is the Japanese together with the renter's own language. */
const questions: Three[] = [
  ['这套房现在还能申请吗？', 'この物件はまだ申し込めますか。', 'Is this home still available?'],
  [
    '留学生可以租吗？需要什么资料？',
    '留学生でも契約できますか。必要な書類を教えてください。',
    'Can an international student rent it? Which papers do you need?',
  ],
  [
    '我还在国外，可以先审查再入住吗？',
    'まだ海外にいます。来日前に審査を受けられますか。',
    'I am still abroad. Can screening be done before I arrive?',
  ],
  [
    '没有日本的保证人，可以用保证公司吗？',
    '日本に保証人がいません。保証会社を利用できますか。',
    'I have no guarantor in Japan. Can I use a guarantor company?',
  ],
  [
    '可以视频看房吗？能把录像发给我吗？',
    'オンライン内見はできますか。録画をいただくことは可能ですか。',
    'Can I view by video? Could you send a recording?',
  ],
  [
    '入住时一共要付多少？有没有没写的费用？',
    '初期費用の総額と、記載以外の費用の有無を教えてください。',
    'What is the total to move in, and are there charges not listed?',
  ],
  ['最早哪天可以入住？', '最短でいつ入居できますか。', 'What is the earliest move-in date?'],
  [
    '退租要提前多久说？清扫费多少？',
    '解約予告は何か月前ですか。退去時の清掃費はいくらですか。',
    'How much notice is needed to leave, and what is the cleaning fee?',
  ],
]
export const phrases = (lang: Lang) =>
  questions.map((q) => ({
    show: say(q, lang),
    send: lang === 'ja' ? q[1] : q[1] + '\n（' + say(q, lang) + '）',
  }))

export const fakeHelp = (lang: Lang) => {
  const l = pick(lang)
  return [
    l(
      '点下面的「举报这套房源」，选原因，附一句经过。',
      '下の「この物件を通報」から理由を選び、状況を書いてください。',
      'Tap “Report this listing” below, pick a reason and say what happened.',
    ),
    l(
      '平台的人会看，结果写在「我的 → 举报处理」。',
      '運営が確認し、結果は「マイページ → 通報」に表示します。',
      'A person reviews it. The result appears under My page → Reports.',
    ),
    l(
      '确认是假的就下架，并扣中介的信誉分。',
      '虚偽と確認した物件は掲載を終了し、不動産会社の信用点を下げます。',
      'A listing found to be fake is removed and the agency loses credit.',
    ),
    l(
      '签约前不要转账。已经付了钱，马上打 188（消费者热线）或去警察署。',
      '契約前に送金しないでください。支払い済みなら188（消費者ホットライン）か警察へ。',
      'Never pay before signing. If you already have, call 188 (consumer hotline) or go to the police.',
    ),
  ]
}
