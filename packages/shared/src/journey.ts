import { pick } from './finderText.js'
import {
  tokyoTime,
  type Application,
  type Viewing,
  type Lang,
  type Inquiry,
  type Property,
} from './domain.js'
import { pendingApplication, applicationStage } from './offer.js'
import { railStop } from './find.js'
import type { DestinationPin } from './preferences.js'
/** A route diagram, not street-level turn-by-turn directions. */
export function tripWaypoints(p?: Property, target?: DestinationPin) {
  if (!target || !p) return undefined
  const points = p.trip?.rail?.legs.flatMap((leg) => [railStop(leg.from), railStop(leg.to)]) ?? []
  return [p, ...points, target].flatMap((pt) => (pt ? [{ lat: pt.lat, lng: pt.lng }] : [])).slice(0, 80)
}
export type PersonalJourney = { applications: Application[]; viewings: Viewing[]; inquiries: Inquiry[] }
export function upcoming(
  { applications, viewings, inquiries }: PersonalJourney,
  lang: Lang,
  now = Date.now(),
) {
  const l = pick(lang)
  const open = applications.filter((a) => pendingApplication(a.status))
  const agenda = viewings.filter((v) => ['requested', 'rescheduling', 'confirmed'].includes(v.status))
  const dates = (v: Viewing) => (v.confirmedSlot ? [v.confirmedSlot] : v.candidateSlots)
  const next = agenda
    .flatMap((v) =>
      dates(v)
        .filter((s) => Date.parse(s.endAt) > now)
        .map((s) => ({ v, start: s.startAt })),
    )
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0]
  const app =
    open.find((a) => a.status === 'needs_info' || a.contract?.status === 'agent_confirmed') ?? open[0]
  const deal = inquiries.find((i) => i.markedSignedAt && i.status !== 'signed' && i.status !== 'closed')
  const thread = (id: string) => inquiries.find((i) => i.id === id)?.threadId
  const event = deal
    ? {
        property: deal.property,
        title: l('待你确认成交', '成約の確認待ち', 'Confirm the outcome'),
        section: 'inquiries',
        thread: deal.threadId,
      }
    : app && (app.status === 'needs_info' || app.contract?.status === 'agent_confirmed' || !next)
      ? {
          property: app.property,
          title: applicationStage(app.status, lang),
          section: 'leases',
          id: app.id,
          thread: thread(app.inquiryId),
        }
      : next
        ? {
            property: next.v.property,
            title:
              (next.v.status === 'confirmed'
                ? l('已约看房', '内見確定', 'Confirmed')
                : next.v.status === 'requested'
                  ? l('待确认', '返答待ち', 'Requested')
                  : l('待你确认改期', '変更を確認', 'Confirm change')) +
              ' · ' +
              tokyoTime(next.start).slice(5) +
              ' JST',
            section: 'viewings',
            thread: thread(next.v.inquiryId),
          }
        : undefined
  return {
    event,
    applications: open.length,
    viewings: new Set(
      agenda.filter((v) => dates(v).some((s) => Date.parse(s.endAt) > now)).map((v) => v.id),
    ).size,
  }
}
