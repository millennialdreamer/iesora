import type { Lang } from './domain.js'
type Story = { title: string; body: string }
export const guides: Record<Lang, Story[]> = {
  zh: [
    {
      title: '月租 7.6 万，入住要准备多少？',
      body: '拿朝凪公寓举例，首月租金和管理费合计 80,000 日元。再加押金 76,000、中介手续费 41,800、保证公司费用 40,000、保险 16,000 和换锁费 16,500，入住时预计需要 270,300 日元。每月固定支出和一次性费用要分开看。',
    },
    {
      title: '还在国内，能先约看房吗？',
      body: '先用「海外审查可」筛选，再通过咨询确认能否视频看房。预约时可以选邮箱、微信或手机号。系统按日本时间记录预约，收到中介确认后再安排行程。',
    },
    {
      title: '看房时，记得多走一段路',
      body: '从最近车站走到门口，再走一次平时去学校的路线。留意坡道、换乘和夜间照明。进屋后看插座、窗边噪音、洗衣机位和手机信号，顺手记下门框尺寸。',
    },
  ],
  ja: [
    {
      title: '家賃7.6万円の初期費用は？',
      body: '朝凪公寓の場合、初月家賃と管理費は80,000円。敷金76,000円、仲介手数料41,800円、保証料40,000円、保険16,000円、鍵交換16,500円で、合計270,300円です。毎月の費用とは分けて考えましょう。',
    },
    {
      title: '来日前に内見を予約するには？',
      body: '「海外審査可」で絞り込み、オンライン内見ができるか問い合わせましょう。メール・WeChat・電話番号で予約できます。日時は日本時間です。',
    },
    {
      title: '内見のとき、駅から歩いてみよう',
      body: '通学路の坂道や乗り換え、夜の明るさを確認しましょう。室内ではコンセント、窓の騒音、洗濯機置き場、携帯の電波や玄関の幅をチェック。',
    },
  ],
  en: [
    {
      title: 'What does it cost to move into a ¥76,000 room?',
      body: 'For the first sample home, rent and management total ¥80,000. Add a ¥76,000 deposit, ¥41,800 brokerage, ¥40,000 guarantee fee, ¥16,000 insurance and ¥16,500 for locks. The move-in estimate is ¥270,300. Budget separately for recurring bills.',
    },
    {
      title: 'Can I book a viewing from abroad?',
      body: 'Filter for “Apply abroad” and ask the agent about video tours. Use email, WeChat or phone to book. Times are in Japan time. Wait for confirmation before traveling.',
    },
    {
      title: 'Walk the route before you decide',
      body: 'Walk from the station to the front door, then check your route to class. Look for slopes, connections and lighting. Inside, check sockets, window noise, laundry space, phone reception and door widths.',
    },
  ],
}
