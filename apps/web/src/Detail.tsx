import { SiteLink } from './sitePaths'
import { tabStorage } from './tabStorage'
import { type ReactNode, lazy, Suspense, useMemo, useState, useEffect } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  CalendarDays,
  ChevronRight,
  FilePenLine,
  GraduationCap,
  Languages,
  MapPin,
  MessageCircle,
  Star,
  TrainFront,
} from 'lucide-react'
import {
  cityNumber,
  type ReviewedOffer,
  costNote,
  withTrip,
  routeSummary,
  splitCosts,
  localized,
  featureText,
  jstDate,
  operationKey,
  safeReturnTo,
  yen,
  type Breakdown,
  type Property,
  type Viewing,
  fakeHelp,
  pick,
  replyText,
  schoolOf,
} from '@iesora/shared'
import { atlasCopy } from './atlas/copy'
import { PhotoViewer, PhotoWall } from './atlas/Gallery'
import { markSeen, useDeviceStore } from './device'
import { MoneyPlan } from './Money'
import { HomeNotes } from './Notes'
import { FloorPlan, RoomEntry, useRoomEditor } from './FloorPlan'
import { Surroundings } from './Surroundings'
import { go, recall, useShell, useAction, useData, Section, Dialog, Loading } from './state'
import { FavoriteButton, Tags } from './Home'
import { SunPlan, SunTag } from './looks/Sun'
import { SchoolWay, Belt } from './looks/Belt'
import { ShareCard } from './looks/ShareCard'
import { ContactFields, readContact, readSlots, SlotFields, textOf, ReportAction } from './Controls'
const PropertyMap = lazy(() => import('./PropertyMap'))

export function MapOnly({ id }: { id: string }) {
  const info = useData('map/' + id + location.search, async (api) =>
    id === 'results' ? api.all<Property>('/properties' + location.search) : [await api.property(id)],
  )
  const list = useMemo(() => info.data ?? [], [info.data])
  return !info.data ? (
    <Loading {...info} />
  ) : (
    <Suspense fallback={<Loading />}>
      <PropertyMap properties={list} embedded />
    </Suspense>
  )
}
export function Costs({ fees }: { fees: Breakdown }) {
  const { t, lang } = useShell()
  const rent = fees.items.find((x) => x.code === 'firstRent')?.amount ?? undefined
  return (
    <div className="costs">
      {fees.items.length > 0 && (
        <ul className="cost-split">
          {splitCosts(fees, lang).map((x) => (
            <li key={x.key} data-part={x.key} style={{ flexGrow: x.amount }}>
              <span>{x.title}</span>
              <b>{yen(x.amount)}</b>
              <small>{x.hint}</small>
            </li>
          ))}
        </ul>
      )}
      <dl>
        {fees.items.map((item, i) => (
          <div className="kv" key={i}>
            <dt>
              {item.label ?? t(item.code)} {item.months != null && <small>× {item.months}</small>}{' '}
              {item.refundable && item.amount !== 0 && <small className="tag">{t('refundable')}</small>}
              <span className="cost-note">{costNote(item, rent, lang)}</span>
            </dt>
            <dd>
              {item.amount != null && yen(item.amount)}{' '}
              {!item.confirmed && <span className="pending-cost">{t('askAgent')}</span>}
            </dd>
          </div>
        ))}
        <div className="kv total">
          <dt>{t(fees.unconfirmed.length ? 'partial' : 'initial')}</dt>
          <dd>{yen(fees.total)}</dd>
        </div>
      </dl>
      <p className="small muted">{t('feeTip')}</p>
    </div>
  )
}
export function CostPage({ id }: { id: string }) {
  const { t } = useShell(),
    r = useData('costs/' + id, (api) => api.costs(id))
  return (
    <div className="narrow flow">
      <SiteLink className="link" href={'/rent/' + id}>
        <ArrowLeft size={16} />
        {t('goBack')}
      </SiteLink>
      <h1>{t('fees')}</h1>
      <p className="note">{t('readOnly')}</p>
      {r.data ? <Costs fees={r.data} /> : <Loading {...r} />}
    </div>
  )
}
export function ContactDialog({
  p,
  kind,
  close,
  booked,
}: {
  booked?: () => void
  p: Property
  kind: 'inquiry' | 'viewing'
  close: () => void
}) {
  const { t, api, toast, update } = useShell(),
    { run, pending } = useAction()
  const [key] = useState(operationKey)
  const ask = kind === 'inquiry'
  return (
    <Dialog title={t(ask ? 'inquire' : 'reserve')} close={close}>
      <form
        className="flow"
        onSubmit={(e) => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget),
            contact = readContact(fd)
          void run(async () => {
            if (ask) {
              const { threadId } = await api.inquire(
                p.id,
                textOf(fd, 'message'),
                contact.value ? contact : undefined,
                key,
              )
              close()
              go('/messages/' + threadId)
            } else {
              await api.reserve(
                p.id,
                readSlots(fd),
                contact.method,
                contact.value,
                textOf(fd, 'mode') === 'online' ? 'online' : 'onsite',
                textOf(fd, 'note'),
                key,
              )
              close()
              if (booked) booked()
              else go('/me/viewings')
              toast(t('booked'))
            }
            update()
          })
        }}
      >
        <p className="note">
          {p.title} · {p.agent.company}
        </p>
        {ask ? (
          <label>
            {t('question')}
            <textarea maxLength={4000} name="message" defaultValue={t('sampleQuestion')} />
          </label>
        ) : (
          <>
            <div className="chips">
              {(['online', 'onsite'] as const).map((mode) => (
                <label className="check" key={mode}>
                  <input type="radio" name="mode" value={mode} defaultChecked={mode === 'online'} />
                  {t(mode)}
                </label>
              ))}
            </div>
            <SlotFields />
            <label>
              {t('note')}
              <input name="note" />
            </label>
          </>
        )}
        <ContactFields optional={ask} />
        <button className="btn" disabled={pending}>
          {t(ask ? 'send' : 'book')}
        </button>
      </form>
    </Dialog>
  )
}
export function ApplyPage({ id }: { id: string }) {
  const { api, t, toast, lang } = useShell(),
    { run, pending } = useAction(),
    l = pick(lang)
  const [key] = useState(operationKey),
    [agreed, agree] = useState(false)
  const [date, changeDate] = useState(''),
    [skip, reason] = useState(''),
    [number, count] = useState('1'),
    [note, write] = useState('')
  const [version, review] = useState<string>()
  const r = useData('apply/' + id, async (a) =>
    Promise.all([
      a.property(id),
      a.all<Viewing>('/me/viewings'),
      a.get<ReviewedOffer>('/me/properties/' + id + '/offer'),
    ]),
  )
  if (!r.data) return <Loading {...r} />
  const [p, all, offer] = r.data
  const viewing = all.find((v) => v.propertyId === id && ['confirmed', 'completed'].includes(v.status))
  const confirm = version === offer.version
  const warning = l(
    '可多人同时申请。中介受理后进入审核，提交不会保留房源，也不会扣费。',
    '同時申込が可能です。受付後に審査が始まります。申込だけで物件が確保されたり費用が発生することはありません。',
    'Multiple applications are welcome. Submission does not reserve this home or charge you. Review starts once accepted.',
  )
  function back() {
    review(undefined)
    agree(false)
  }
  return (
    <div className="narrow flow">
      <SiteLink className="link" href={'/rent/' + id}>
        <ArrowLeft size={16} />
        {t('goBack')}
      </SiteLink>
      <h1>{confirm ? l('最后核对', '最終確認', 'Final review') : t('leaseApply')}</h1>
      <div className="box flow">
        <h3>{p.title}</h3>
        <p>
          {t('monthly')} {yen(offer.rent + offer.mgmtFee)} ·{' '}
          {t(offer.costs.unconfirmed.length ? 'partial' : 'initial')} {yen(offer.costs.total)}
        </p>
        {offer.quoteId && (
          <div className="note">
            {l('中介报价', '見積もり', 'Agent quote')} · {offer.startDate} {offer.note}
          </div>
        )}
        <p className="muted">{warning}</p>
      </div>
      {confirm ? (
        <div className="box flow">
          <h2>{l('申请资料', 'お申込内容', 'Application details')}</h2>
          <p>
            {t('moveIn')} {date} · {t('occupants')} {number}
          </p>
          <p>
            {viewing
              ? t('viewed')
              : t('skipReason') +
                ' · ' +
                (skip === 'overseas' ? t('abroad') : l('其他原因', 'その他の理由', 'Another reason'))}
          </p>
          {note && <p>{note}</p>}
          <Costs fees={offer.costs} />
          <label className="check">
            <input type="checkbox" checked={agreed} onChange={(e) => agree(e.target.checked)} />
            {t('consent')}
          </label>
          <div className="actions">
            <button className="soft" type="button" onClick={back} disabled={pending}>
              {t('change')}
            </button>
            <button
              type="button"
              className="btn"
              disabled={!agreed || pending}
              onClick={() =>
                void run(async () => {
                  if (!agreed || !confirm) return
                  try {
                    const { application } = await api.apply(
                      id,
                      {
                        feeVersion: version,
                        viewingId: viewing?.id,
                        skipViewingReason: viewing ? undefined : skip,
                        desiredMoveInDate: date,
                        occupants: Number(number),
                        message: note || undefined,
                      },
                      key,
                    )
                    go('/me/leases/' + application.id)
                    toast(t('applied'))
                  } catch (e) {
                    back()
                    r.reload()
                    throw e
                  }
                })
              }
            >
              {t('submitApplication')}
            </button>
          </div>
        </div>
      ) : (
        <form
          className="box flow"
          onSubmit={(e) => {
            e.preventDefault()
            review(offer.version)
            window.scrollTo(0, 0)
          }}
        >
          <details>
            <summary>
              {t('viewCosts')} · {yen(offer.costs.total)}
            </summary>
            <Costs fees={offer.costs} />
          </details>
          {viewing ? (
            <span>{t('viewed')}</span>
          ) : (
            <label>
              {t('skipReason')}
              <select
                name="skipViewingReason"
                value={skip}
                onChange={(e) => reason(e.target.value)}
                required
              >
                <option value="">{t('choose')}</option>
                <option value="overseas">{t('abroad')}</option>
                <option value="other">{l('其他原因', 'その他の理由', 'Another reason')}</option>
              </select>
            </label>
          )}
          <label>
            {t('moveIn')}
            <input
              name="desiredMoveInDate"
              type="date"
              value={date}
              onChange={(e) => changeDate(e.target.value)}
              required
              min={jstDate()}
            />
          </label>
          {offer.startDate && (
            <button type="button" className="link fit" onClick={() => changeDate(offer.startDate!)}>
              {l('采用报价起租日', '見積もりの日付', 'Use quoted date')} {offer.startDate}
            </button>
          )}
          <label>
            {t('occupants')}
            <input
              name="occupants"
              type="number"
              required
              min={1}
              max={30}
              value={number}
              onChange={(e) => count(e.target.value)}
            />
          </label>
          <label>
            {t('note')}
            <textarea
              name="message"
              maxLength={2000}
              value={note}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          <button className="btn" type="submit">
            {l('核对费用和资料', '費用と内容を確認', 'Review costs & details')}
          </button>
        </form>
      )}
    </div>
  )
}
function BackLine() {
  const { t } = useShell()
  return (
    <div className="backline">
      <SiteLink className="link" href={safeReturnTo(tabStorage.getItem('iesora.browse') || '/rent')}>
        <ArrowLeft size={18} />
        {t('back')}
      </SiteLink>
    </div>
  )
}
export function Detail({ id }: { id: string }) {
  const [dialog, show] = useState<'inquiry' | 'viewing'>()
  const { user, requireTenant, t, api } = useShell()
  const { run } = useAction()
  const info = useData('detail/' + id, (a) => a.detail(id))
  const p = info.data?.property
  useEffect(() => {
    if (!p) return
    const title = p.title + ' · ' + yen(p.monthly) + ' · 住晴 Iesora'
    document.title = title
    const nodes = Object.entries({
      'og:title': title,
      'og:image': new URL('/api/v1/properties/' + p.id + '/share.webp', location.origin).href,
      'og:url': location.href,
    }).map(([property, content]) => {
      const el =
        document.head.querySelector<HTMLMetaElement>('meta[property="' + property + '"]') ??
        document.createElement('meta')
      el.setAttribute('property', property)
      el.content = content
      if (!el.isConnected) document.head.append(el)
      return el
    })
    return () => nodes.forEach((n) => n.remove())
  }, [p])
  if (!info.data || !p) {
    const known = recall(id)
    return known && !info.error ? (
      <>
        <BackLine />
        <PhotoWall p={known} />
        <div className="details" aria-busy="true">
          <div className="detailmain">
            <div className="heading">
              <h1>{known.title}</h1>
              <p className="at-skeleton-lines" role="status" aria-label={t('loading')}>
                <i />
                <i />
                <i />
              </p>
            </div>
          </div>
          <aside className="booking">
            <div className="bookingcard">
              <div className="price">
                <strong>{yen(known.monthly)}</strong>
                <span>
                  / {t('month')} · {t('includeFee')}
                </span>
              </div>
            </div>
          </aside>
        </div>
      </>
    ) : (
      <Loading {...info} />
    )
  }
  return (
    <>
      <PropertyView
        p={p}
        fees={info.data.costs}
        contact={(kind) => {
          if (!requireTenant()) return
          if (kind === 'inquiry')
            void run(async () => {
              const q = await api.inquire(p.id)
              go('/messages/' + q.threadId)
            })
          else show(kind)
        }}
        afterFees={
          (!user || user.role === 'student') && (
            <SiteLink className="outline" href={'/rent/' + p.id + '/apply'}>
              <FilePenLine size={17} />
              {t('leaseApply')}
              <ArrowRight size={16} />
            </SiteLink>
          )
        }
        reporting={<ReportAction targetType="property" targetId={p.id} />}
      />
      {dialog && <ContactDialog kind={dialog} p={p} close={() => show(undefined)} />}
    </>
  )
}
export function PropertyView({
  p,
  fees,
  contact,
  afterFees,
  reporting,
  sampleText,
}: {
  p: Property
  fees: Breakdown
  contact: (kind: 'inquiry' | 'viewing') => void
  afterFees?: ReactNode
  reporting?: ReactNode
  sampleText?: string
}) {
  const { t, lang, user, api, login } = useShell(),
    { pending, run } = useAction()
  const [zoom, setZoom] = useState<number>()
  const studio = useRoomEditor(p, !!sampleText)
  const target = useDeviceStore().discovery?.target
  const timed = useMemo(() => withTrip(p, target), [p, target])
  const [translation, set] = useState<{ lang: string; text: string }>()
  const translated = translation?.lang === lang
  const list = useMemo(() => [p], [p])
  useEffect(() => markSeen(p.id), [p.id])
  const copy = atlasCopy(lang)
  const agent = p.agent,
    staff = user && user.role !== 'student'
  const facts = [
    ['layout', p.layout],
    ['area', p.sizeSqm + ' m²'],
    ['orientation', featureText(p.orientation || '—', lang)],
    ['structure', featureText(p.structure || '—', lang)],
    ['builtYear', p.builtYear || '—'],
    ['floor', p.floor + ' / ' + p.totalFloors],
  ] as const
  return (
    <>
      <BackLine />
      <PhotoWall p={p} open={setZoom}>
        <FavoriteButton p={p} />
      </PhotoWall>
      {studio.portal}
      <div className="rs-strip">
        <RoomEntry launch={() => studio.open()} saved={studio.saved} />
        {cityNumber(p.id) !== undefined && (
          <SiteLink className="iv-more" href={'/unit?id=' + cityNumber(p.id) + '&street=1'}>
            <MapPin size={16} />
            {pick(lang)('查看 3D 街区与周边', '3D 街区・周辺を見る', 'Explore 3D surroundings')}
          </SiteLink>
        )}
      </div>
      <div className="details">
        <div className="detailmain">
          <div className="heading">
            <div className="at-detail-title">
              <h1>{p.title}</h1>
              <SiteLink href="#property-map">
                <MapPin size={15} />
                {t('map')}
              </SiteLink>
            </div>
            <div className="at-detail-mobile">
              <span>
                <b>{yen(p.monthly)}</b> / {t('month')} · {t('includeFee')}
              </span>
              <SiteLink href={'/rent/' + p.id + '/costs'}>
                {fees.items.length ? (
                  <>
                    {fees.unconfirmed.length ? t('partial') : copy.total} <b>{yen(fees.total)}</b>
                  </>
                ) : (
                  t('askAgent')
                )}
                <ChevronRight size={15} />
              </SiteLink>
            </div>
            <div className="factsline">
              {p.stations.map((s) => (
                <span key={s.stationId + s.line}>
                  <TrainFront size={17} />
                  {localized(s.station, lang)} · {s.line} · {t('walk')} {s.walkMin} {t('minUnit')}
                </span>
              ))}
              {p.firstSchoolId && (
                <SiteLink className="link" href={'/schools/' + p.firstSchoolId}>
                  <GraduationCap size={18} />
                  {schoolOf(p, lang)}
                </SiteLink>
              )}
            </div>
            <SunTag p={p} />
            <Tags p={p} />
          </div>
          {target && timed.trip ? (
            <div className="lk-way">
              <b>
                {target.name} · {routeSummary(timed, lang).split(' · ')[0]}
              </b>
              <Belt trip={timed.trip} names />
            </div>
          ) : (
            <SchoolWay p={p} school={p.firstSchool ?? undefined} />
          )}
          <dl className="facts">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{t(k)}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <aside className="booking">
          <div className="bookingcard">
            <div className="price">
              <strong>{yen(p.monthly)}</strong>
              <span>
                / {t('month')} · {t('includeFee')}
              </span>
            </div>
            <p className="muted">
              {t('rent')} {yen(p.rent)} + {t('mgmtFee')} {yen(p.mgmtFee)}
            </p>
            <div className="kv quote">
              <span>{t(fees.unconfirmed.length ? 'partial' : 'initial')}</span>
              <b>{fees.items.length ? yen(fees.total) : t('askAgent')}</b>
            </div>
            <SiteLink className="link cost-link" href={'/rent/' + p.id + '/costs'}>
              {t('viewCosts')}
              <ChevronRight size={16} />
            </SiteLink>
            <div className="agency">
              <SiteLink className="flex" href={'/agents/' + agent.id}>
                <Building2 size={20} />
                <h3>{agent.company}</h3>
                {agent.verified && (
                  <span className="verified">
                    <BadgeCheck size={16} />
                    {t('verified')}
                  </span>
                )}
              </SiteLink>
              {agent.licenseNo && <small>{agent.licenseNo}</small>}
              {replyText(agent, lang) && <p className="reply">{replyText(agent, lang)}</p>}
              <dl className="agentstats">
                <div>
                  <dt>{t('credit')}</dt>
                  <dd>{agent.creditScore}</dd>
                </div>
                <div>
                  <dt>{t('rating')}</dt>
                  <dd>
                    <Star size={16} fill="#ffb64c" stroke="#ffb64c" /> {agent.rating || '—'}
                  </dd>
                </div>
                <div>
                  <dt>{t('deals')}</dt>
                  <dd>{agent.dealCount}</dd>
                </div>
              </dl>
            </div>
            {!staff && (
              <div className="bookrow">
                <p className="bookprice">
                  <b>{yen(p.monthly)}</b>
                  <small>
                    {copy.total}{' '}
                    {fees.items.length && !fees.unconfirmed.length ? yen(fees.total) : t('askAgent')}
                  </small>
                </p>
                <button className="btn" onClick={() => contact('inquiry')}>
                  <MessageCircle size={18} />
                  {t('inquire')}
                </button>
                <button className="btn orange" onClick={() => contact('viewing')}>
                  <CalendarDays size={18} />
                  {t('reserve')}
                </button>
              </div>
            )}
            {!staff && (
              <p className="private">
                {pick(lang)(
                  '中介看不到你的电话和邮箱，除非你自己写。',
                  '電話番号やメールは、自分で書かない限り不動産会社に見えません。',
                  'The agent cannot see your phone or email unless you share it.',
                )}
              </p>
            )}
          </div>
        </aside>
        <div className="detailmore">
          <nav
            className="detail-nav"
            aria-label={pick(lang)('本页内容', 'このページの内容', 'On this page')}
          >
            {(
              [
                ['home-sun', '太阳', '日当たり', 'Sun'],
                ['home-fees', '费用', '費用', 'Costs'],
                ['property-map', '地图', '地図', 'Map'],
                ['home-plan', '房间', '間取り', 'Rooms'],
                ['home-area', '周边', '周辺', 'Area'],
              ] as const
            ).map(([to, zh, ja, en]) => (
              <button
                type="button"
                key={to}
                onClick={() =>
                  document.getElementById(to)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
              >
                {pick(lang)(zh, ja, en)}
              </button>
            ))}
          </nav>
          <div id="home-sun" />
          <Section title={pick(lang)('太阳几点照进来', '日の入る時間', 'When the sun comes in')}>
            <SunPlan p={p} model={studio.model} onOpen={studio.open} />
          </Section>
          <div id="home-fees" />
          <Section title={t('fees')}>
            <Costs fees={fees} />
            <MoneyPlan p={p} fees={fees} />
            {afterFees}
          </Section>
          <Section
            title={t('description')}
            action={
              <button
                className="soft"
                disabled={pending}
                onClick={() => {
                  if (sampleText) return set(translated ? undefined : { lang, text: sampleText })
                  if (!user) return login()
                  void run(async () => {
                    if (translated) return set(undefined)
                    set({ lang, text: (await api.translate(p.id, lang)).text })
                  })
                }}
              >
                <Languages size={17} />
                {t(translated ? 'original' : 'translate')}
              </button>
            }
          >
            <p className="prose">{translated ? translation.text : p.description}</p>
          </Section>
          <div id="property-map" tabIndex={-1}>
            <Section title={t('map')}>
              <p className="flex muted">
                <MapPin size={17} />
                {p.addressPublic}
              </p>
              <small>
                {t('demoMap')} · {p.lat}, {p.lng}
              </small>
              <Suspense fallback={<Loading />}>
                <PropertyMap properties={list} pin={target} />
              </Suspense>
            </Section>
          </div>
          <div id="home-plan" />
          <FloorPlan p={p} model={studio.model} open={() => studio.open()} photo={setZoom} />
          <div id="home-area" />
          <Surroundings p={p} />
          {!staff && <HomeNotes p={p} />}
          <details className="notes">
            <summary>
              <b>
                {pick(lang)('发现这套是假的怎么办', '虚偽の物件を見つけたら', 'If this listing is fake')}
              </b>
            </summary>
            <ol className="steps">
              {fakeHelp(lang).map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ol>
          </details>
          <ShareCard p={p} />
          {reporting}
        </div>
      </div>
      {zoom !== undefined && <PhotoViewer p={p} start={zoom} close={() => setZoom(undefined)} />}
    </>
  )
}
