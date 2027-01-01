import { useState } from 'react'
import { guideSlugs, polyString, railStop, readPoly, type Lang } from '@iesora/shared'
import { sampleHome, homes, schools, stations, agents } from './catalog'
import { comparison, compareUrl, readBox, boxString } from '../atlas/query'
import { tabStorage } from '../tabStorage'

export type Entry =
  | { id: string; home: string; at: string; kind: 'form'; date: string; occupants: number }
  | { id: string; home: string; at: string; kind: 'question'; message: string }
  | { id: string; home: string; at: string; kind: 'tour'; slot: string; mode: 'online' | 'onsite' }
type Device = { lang: Lang; saved: string[]; entries: Entry[] }
const defaults: Device = { lang: 'zh', saved: [], entries: [] }
const storageKey = 'iesora.sample.v1'
export function isHome(id: string) {
  return typeof id === 'string' && !!sampleHome(id)
}
function read(): { data: Device; temporary: boolean } {
  try {
    const src = localStorage.getItem(storageKey)
    if (!src) return { data: defaults, temporary: false }
    const { lang, saved, entries } = JSON.parse(src)
    return {
      data: {
        lang: lang === 'ja' || lang === 'en' ? lang : 'zh',
        saved: Array.isArray(saved) ? saved.filter(isHome) : [],
        entries: Array.isArray(entries)
          ? entries
              .filter(
                (x) =>
                  x &&
                  typeof x.id === 'string' &&
                  isHome(x.home) &&
                  typeof x.at === 'string' &&
                  Number.isFinite(Date.parse(x.at)) &&
                  ((x.kind === 'form' &&
                    typeof x.date === 'string' &&
                    Number.isFinite(Date.parse(x.date)) &&
                    Number.isInteger(x.occupants) &&
                    x.occupants > 0) ||
                    (x.kind === 'question' && typeof x.message === 'string') ||
                    (x.kind === 'tour' &&
                      typeof x.slot === 'string' &&
                      Number.isFinite(Date.parse(x.slot)) &&
                      ['online', 'onsite'].includes(x.mode))),
              )
              .slice(0, 100)
          : [],
      },
      temporary: false,
    }
  } catch {
    return { data: defaults, temporary: true }
  }
}
export function useDevice() {
  const [{ data, temporary }, show] = useState(read)
  function save(delta: Partial<Device>) {
    const next = { ...data, ...delta }
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      show({ data: next, temporary: false })
      return true
    } catch {
      show({ data: next, temporary: true })
      return false
    }
  }
  return { data, save, temporary }
}
export function lastMap() {
  const prior = tabStorage.getItem('iesora.browse') ?? ''
  return /^\/(rent|schools\/[\da-f-]{36})(\?|$)/i.test(prior) ? prior : '/rent'
}
// Never forward a visitor's note, time, private route, tracking parameter or arbitrary search text.
export function sharePath(path: string, query: string) {
  const p = new URLSearchParams(query)
  const page = path.replace(/\/+$/, '') || '/'
  const [, section, id] = page.split('/')
  if (page === '/explore') return '/explore'
  if (section === 'compare') {
    const ids = comparison(p.get('ids')).filter(isHome)
    const school = schools.find((s) => s.id === p.get('schoolId'))
    return ids.length ? compareUrl(ids, school?.id) : '/'
  }
  if (section === 'rent' && id && isHome(id))
    return '/rent/' + id + (page.endsWith('/costs') ? '/costs' : '')
  if (section === 'guide') return '/guide/' + (guideSlugs.includes(id ?? '') ? id : guideSlugs[0])
  if (page === '/schools') return page
  if (section === 'agents' && id && agents.some((a) => a.id === id)) return '/agents/' + id
  if (section !== 'rent' && section !== 'schools') return '/'
  const base = section === 'schools' && schools.some((s) => s.id === id) ? '/schools/' + id : '/rent'
  const out = new URLSearchParams()
  // "need" comes from the visitor's own visa answers, so it never goes into a link.
  for (const k of [
    'rentMin',
    'rentMax',
    'sizeMin',
    'sizeMax',
    'walkMax',
    'initialMax',
    'campusMax',
    'tripMax',
    'transferMax',
    'freshDays',
    'saveMin',
  ]) {
    const v = p.get(k)
    if (v && /^\d{1,8}(\.\d{1,2})?$/.test(v)) out.set(k, v)
  }
  for (const [k, places] of [
    ['schoolId', schools],
    ['school2', schools],
    ['agentId', agents],
    ['pick', homes],
  ] as const) {
    const v = p.get(k)
    if (v && places.some((item) => item.id === v)) out.set(k, v)
  }
  const stop = railStop(p.get('to'))
  if (stop) out.set('to', stop.nameJa)
  const stationIds = p
    .get('stationId')
    ?.split(',')
    .filter((v) => stations.some((s) => s.id === v))
  if (stationIds?.length) out.set('stationId', stationIds.join(','))
  const poly = readPoly(p.get('poly'))
  if (poly) out.set('poly', polyString(poly))
  if (/^\d{4}-\d\d-\d\d$/.test(p.get('moveIn') ?? '')) out.set('moveIn', p.get('moveIn')!)
  for (const [k, choices] of Object.entries({
    layouts: homes.map((h) => h.layout),
    prefer: homes.flatMap((h) => h.tags),
    tags: homes.flatMap((h) => h.tags),
    price: ['initial', 'monthly'],
    sort: ['newest', 'rentAsc', 'walkAsc', 'tripAsc', 'yearAsc', 'recommended'],
    view: ['map', 'list', 'full'],
    mode: ['all'],
  })) {
    const allowed = [
      ...new Set(
        p
          .get(k)
          ?.split(',')
          .filter((x) => (choices as string[]).includes(x)),
      ),
    ]
    if (allowed.length) out.set(k, allowed.join(','))
  }
  const b = readBox(p.get('box'))
  if (b) out.set('box', boxString(b))
  const q = p.get('q')
  if (
    q &&
    homes.some((h) => [h.title, h.city, h.nearestStation, h.school, h.addressPublic, h.layout].includes(q))
  )
    out.set('q', q)
  return base + (out.size ? '?' + out.toString() : '')
}
