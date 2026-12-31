import { roomArt } from './room.js'
import type { Property } from '../domain.js'
// The same original illustrations as the design study. No listing text becomes XML.
const repeat = (n: number, fn: (index: number) => string) =>
  Array.from({ length: n }, (_, i) => fn(i)).join('')
let seed = 1812
const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const exterior = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420">
<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#8dbfd7"/><stop offset="1" stop-color="#fbefcf"/></linearGradient>
<pattern id="brick" width="18" height="8" patternUnits="userSpaceOnUse"><path d="M1 1h18M1 1v8" stroke="#947156" stroke-width=".7" opacity=".3"/></pattern></defs>
<path fill="url(#sky)" d="M0 0H640V420H0Z"/>
<path fill="#fffff6" d="M0 96Q22 57 55 81q15-56 58-2 32-25 51 9l66 5Zm412 24q14-18 38-16 13-32 33-24 13-61 62-54 36 0 48 37 39-10 74 52Z"/>
<path fill="#728c97" d="m-20 207 101-36 56 25v192H0M489 166l102-37 90 11v316H489"/>
<path fill="#d9cfbd" d="m-26 215 111-39v223H-12M497 180l115-40v275H500Z"/>
<g transform="translate(118 105) skewY(-10)">
<path fill="#f0dbaf" d="M0 0H315V365H0Z"/><path fill="#ae8766" d="M314 0l112 49v349l-112-32z"/>
<path fill="url(#brick)" d="M0 0H314l112 49v349l-112-32H0Z"/>
<path fill="#f6e5c1" d="M-8-13h332v15H-8Z"/><path fill="#9b765a" d="M324-13l110 48v16L324 2Z"/>
<path fill="#685343" d="M10 8h283v304H10Z"/><path fill="#8c644e" d="M-7 2h324v7H-7Z"/>
${repeat(
  4,
  (f) => `<g transform="translate(0 ${13 + f * 76})">
${repeat(
  3,
  (i) => `<g transform="translate(${13 + i * 94} 0)">
<rect x="0" y="0" width="89" height="68" fill="#967f67"/><rect x="7" y="4" width="62" height="54" fill="#554938"/><rect x="10" y="7" width="56" height="49" fill="${(f + i) % 3 === 1 ? '#88a8af' : '#566f79'}"/>
<path d="M10 25l43-18h13L10 45ZM37 7v41" fill="#aec8c7" stroke="#6a7e7e" stroke-width="2" opacity=".58"/>
<path d="M10 7h13v46H10ZM55 7h10v46H55Z" fill="#f5e6d3" opacity="${f === 2 ? '.78' : '.3'}"/>
<rect x="0" y="38" width="89" height="28" fill="#d1d2bc"/><path d="M0 36h89" stroke="#5b5e55" stroke-width="4"/>
${repeat(14, (i) => `<path d="M${2 + 6 * i} 37v28" stroke="#697069" stroke-width="2"/>`)}
<path d="M88 1h8v69h-8z" fill="#ecd6b2"/>
</g>`,
)}
<path fill="#f6e5c5" d="M-5 65h312v9H-5Z"/><path fill="#694d36" d="M-4 74h311v5H-4Z"/>
<g transform="translate(341 7) skewY(20)"><path d="M0 0h45v38H0z" fill="#674e3e"/><rect x="4" y="5" width="37" height="27" fill="#79949b"/><path d="M2 34h46M22 1v30" stroke="#dfb58c" stroke-width="5"/></g>
</g>`,
)}
<path fill="#debe95" d="M-10 0h19v351h-19ZM285 0h30v351h-30Z"/>
<path fill="#f9ebca" d="M-11 0h6v350h-6Zm296 0h5v350h-5Z"/>
<path d="M412 61v347" stroke="#544d42" stroke-width="5"/>
<path d="M70-18v-41m-21 10h46M435 167l14 6v209" stroke="#434643" stroke-width="4" fill="none"/>
</g>
<rect y="362" width="640" height="58" fill="#c0b39f"/>
<path d="M0 419 640 371v75H0" fill="#657981"/>
<path d="M88 400 98 33m-27 44h56" stroke="#505552" stroke-width="9"/>
<g stroke="#3f4b4f" stroke-width="1.8" fill="none"><path d="M-40 27Q260 211 665-40"/><path d="M-20 39Q320 212 669-26"/><path d="M8 78Q316 250 714-6"/></g>
${[14, 47, 91, 557, 589, 618, 154, 423].map((x, i) => `<g transform="translate(${x} ${i < 6 ? 300 : 355})"><path d="M0 63L4-92" stroke="#575138" stroke-width="12"/>${repeat(38, () => `<circle cx="${Math.round(rng() * 109 - 54)}" cy="${Math.round(rng() * 98 - 121)}" r="${Math.round(rng() * 22 + 6)}" fill="${['#376656', '#488262', '#84a851', '#637e3f', '#729751', '#9ab46a'][Math.floor(rng() * 6)]}"/>`)}</g>`).join('')}
<path d="M0 345l187-8v46L0 404Zm439-34 202 3v64l-202-5Z" fill="#cebc9f"/>
<path d="M0 343l187-10m248-25 222 2" stroke="#efe4d3" stroke-width="9"/>
<path d="M253 344l118-9v28l-119 11Z" fill="#a8846a"/>
</svg>`
const plan = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420">
<rect width="640" height="420" fill="#f0eee8"/>
<g transform="translate(66 48)">
<path d="M380 24h129v272H380Z" fill="#e2e7df" stroke="#78918d" stroke-width="5"/>
<path d="M411 30v261" stroke="#416565" stroke-width="8"/>
<g stroke="#304744" stroke-width="8" stroke-linejoin="round">
<rect x="0" y="0" width="440" height="320" fill="#fff4d7"/>
<rect x="2" y="2" width="125" height="134" fill="#d4e6ea"/>
<rect x="2" y="233" width="136" height="86" fill="#ebe7de"/>
<path d="M0 142v84M21 139h74M137 311v-69" stroke="#f8eedd" stroke-width="11"/>
</g>
<g stroke="#7596a3" stroke-width="3" fill="#faffff"><rect x="11" y="12" width="50" height="98" rx="13"/><circle cx="48" cy="22" r="4"/><ellipse cx="99" cy="49" rx="14" ry="21"/><rect x="79" y="16" width="38" height="14"/><rect x="83" y="76" width="36" height="36" rx="10"/></g>
<g stroke="#6c7c77" stroke-width="3" fill="none"><path d="M0 225h78q0-59-78-78M98 136v74q-58 0-71-74M137 308h-10V245h10M30 245v62M59 245v62M89 245v62"/>
<path d="M151 314h110V267H151Z" fill="#d7e2df"/>
<circle cx="240" cy="289" r="12"/><circle cx="240" cy="289" r="8"/><rect x="158" y="273" width="46" height="32" rx="4" fill="#f8faf7"/></g>
<path d="M437 44v217" stroke="#fff" stroke-width="13"/><path d="M435 44v210m9 9V56" stroke="#729b9e" stroke-width="3"/>
<g font-family="PingFang SC,sans-serif" text-anchor="middle" fill="#556967">
<text x="278" y="146" font-size="33" font-weight="650">1R</text>
<text x="469" y="178" transform="rotate(90 469 178)" font-size="21">BALCONY</text>
</g></g></svg>`

export function atlasArt(p: Pick<Property, 'art' | 'layout'>): {
  kind: 'room' | 'building' | 'plan'
  svg: string
} {
  // A listing without photos shows a plan, never an invented room.
  if (!p.art || (p.layout === '1R' && p.art % 2 === 0)) return { kind: 'plan', svg: plan }
  if (p.art % 5 === 0) return { kind: 'building', svg: exterior }
  return { kind: 'room', svg: roomArt(p.art) }
}

/** Swipe order: the usual cover first, then the remaining views. */
export function homeGallery(p: Pick<Property, 'art' | 'layout'>) {
  const cover = atlasArt(p)
  const named = plan.replace('>1R<', '>' + p.layout.replace(/[^\w]/g, '') + '<')
  if (!p.art) return [{ kind: 'plan' as const, svg: named }]
  const views = [
    { kind: 'room' as const, svg: roomArt(p.art) },
    { kind: 'plan' as const, svg: named },
    { kind: 'building' as const, svg: exterior },
  ]
  return [cover.kind === 'plan' ? views[1]! : cover, ...views.filter((v) => v.kind !== cover.kind)]
}
