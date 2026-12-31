import { SiteLink } from './sitePaths'
import { ChevronRight, BadgeCheck, BookOpen, GraduationCap, ArrowRight } from 'lucide-react'
import {
  creditNote,
  noReviews,
  guideSlugs,
  guides,
  localized,
  type School,
  type Agent,
  type Review,
} from '@iesora/shared'
import { useData, useShell, Empty, Loading, go, Section } from './state'
import { Homes, SearchForm } from './Home'
export function Schools({ query }: { query: string }) {
  const { t, lang } = useShell()
  const q = new URLSearchParams(query).get('q') || ''
  const resource = useData('schools?' + query, (api) => api.all<School>('/schools?' + query))
  return (
    <div className="flow">
      <h1>{t('schools')}</h1>
      <div className="finder">
        <SearchForm key={q} initial={q} onSearch={(v) => go('/schools?q=' + encodeURIComponent(v))} />
      </div>
      <div className="directory">
        {resource.data?.map((s) => (
          <SiteLink className="box flow" key={s.id} href={'/schools/' + s.id}>
            <div className="head">
              <GraduationCap size={25} />
              <ChevronRight size={17} />
            </div>
            <div>
              <h3>{localized(s, lang)}</h3>
              <small>
                {lang === 'ja' ? s.nameKana : s.nameJa} · {s.city}
              </small>
            </div>
            <strong>
              {s.propertyCount} {t('found')}
            </strong>
          </SiteLink>
        ))}
      </div>
      {!resource.data ? <Loading {...resource} /> : !resource.data.length ? <Empty /> : null}
    </div>
  )
}
export function Agents() {
  const { t } = useShell()
  const data = useData('rank', (api) => api.all<Agent>('/agents'))
  return (
    <div className="narrow flow">
      <h1>{t('agents')}</h1>
      {!data.data ? (
        <Loading {...data} />
      ) : (
        data.data.map((a, i) => (
          <SiteLink key={a.id} className="box flow" href={'/agents/' + a.id}>
            <div className="head">
              <h3>
                {i + 1}　{a.company}　<BadgeCheck size={18} color="var(--teal)" />
              </h3>
              <ArrowRight size={17} />
            </div>
            <p>
              {t('credit')} {a.creditScore}　{t('deals')} {a.dealCount}　{t('rating')} {a.rating || '—'}
            </p>
          </SiteLink>
        ))
      )}
    </div>
  )
}
export function AgentProfile({ id }: { id: string }) {
  const { t, lang } = useShell()
  const info = useData('agent/' + id, async (api) =>
    Promise.all([
      api.get<Agent>('/agents/' + id),
      api.properties({ agentId: id }),
      api.all<Review>('/agents/' + id + '/reviews'),
    ]),
  )
  if (!info.data) return <Loading {...info} />
  const [a, items, reviews] = info.data
  return (
    <>
      <div className="box flow">
        <div className="head">
          <h1>
            {a.company} <BadgeCheck size={24} color="var(--teal)" />
          </h1>
          <SiteLink className="link" href="/agents">
            {t('agents')}
          </SiteLink>
        </div>
        <p>
          {t('licenseNo')}　{a.licenseNo}
        </p>
        <p>
          {t('credit')} {a.creditScore}　{t('rating')} {a.rating || '—'} ({a.reviewCount})　{t('deals')}{' '}
          {a.dealCount}
        </p>
        <p className="small muted">{creditNote[lang]}</p>
        {!reviews.length && <p className="note">{noReviews[lang]}</p>}
        {reviews.map((r) => (
          <p className="note" key={r.id}>
            {'★'.repeat(r.stars)} · {r.body}
          </p>
        ))}
      </div>
      <Section title={t('published') + ' · ' + items.length}>
        <Homes items={items} />
      </Section>
    </>
  )
}
const policies = {
  terms: [
    '请提供真实的申请和联系信息，仅将站内消息用于租房沟通。中介须核对房源及费用后提交审核。遇到可疑行为，请从咨询记录举报。',
    '正確な情報を入力し、住まい探しに関する連絡にのみご利用ください。不審な行為は通報できます。',
    'Provide accurate information and use the inbox for housing inquiries. Report suspicious conduct through the inquiry record.',
  ],
  privacy: [
    '联系方式只在你主动提供给对应中介时共享。执照、证据和合同为私有文件。你可以在设置中调整公开范围，或注销账号并匿名化资料。对账所需记录会保留。',
    '連絡先は自分で入力した場合に担当会社へ共有します。契約書や証拠は非公開です。設定から公開範囲の変更と退会ができます。精算記録は保持します。',
    'Contact details are shared when you provide them to the listing agent. Contracts and evidence are private. Settings let you change profile visibility or delete your account. Reconciliation records are retained.',
  ],
  'rental-statement': [
    '平台不代收租金。房源、价格和空室情况由中介提供，请在签约前核实。通勤按直线距离估算，未确认的费用单独列出。示例数据不代表真实在租房源。',
    '家賃を代理受領しません。賃料・空室状況は契約前に確認してください。徒歩時間は概算です。サンプル物件は架空です。',
    'We do not collect rent. Confirm availability, prices and unconfirmed fees with the agent. Commutes are estimates. Sample listings are fictional.',
  ],
}
export function Article({ page, slug }: { page: string; slug: string }) {
  const { t, lang } = useShell()
  const article = guides[lang][guideSlugs.indexOf(slug)]
  if (page === 'guide' && !article) return <Empty>404</Empty>
  const policy = policies[page as keyof typeof policies]
  return (
    <div className="narrow flow">
      <BookOpen size={28} color="var(--orange)" />
      <h1>
        {article?.title ??
          t(page === 'privacy' ? 'privacy' : page === 'terms' ? 'terms' : 'rentalStatement')}
      </h1>
      <p className="prose">{article?.body ?? policy?.[lang === 'zh' ? 0 : lang === 'ja' ? 1 : 2]}</p>
      <SiteLink href="/rent" className="btn fit">
        {t('browse')}
      </SiteLink>
    </div>
  )
}
