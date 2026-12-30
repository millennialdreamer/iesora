// Twenty locally drawn illustrative rooms. No user-supplied markup is interpolated.
const tile = (n: number, draw: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => draw(i)).join('')
const palettes = [
  ['#fbf0de', '#d6baa2', '#d9a56f', '#936244', '#fffbf0', '#8ba999', '#426d66', '#f4bd6a'],
  ['#dfebe9', '#a5c5c1', '#c9955d', '#75523e', '#f8f1df', '#7897ad', '#345675', '#dca45f'],
  ['#f9e2cd', '#e1b49e', '#d2a583', '#855639', '#fff5df', '#da825b', '#ac523c', '#ecb76b'],
  ['#eaddc6', '#b9b3a2', '#bc8f68', '#6c503c', '#fbf4e0', '#b0b678', '#687844', '#da9551'],
  ['#f2e9e2', '#d4babc', '#dab490', '#865a48', '#faf7f3', '#c99189', '#9c5e5c', '#ebb171'],
] as const
const grad = (id: string, a: string, b: string, x = 1, y = 1) =>
  `<linearGradient id="${id}" x1="0%" y1="0%" x2="${x * 100}%" y2="${y * 100}%"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`
function plant(x: number, y: number, s: number, clay: string) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
 <ellipse cx="6" cy="1" rx="23" ry="4" fill="#51301c" opacity=".18"/>
 <path d="M0-22Q-6-65-14-76M0-16L8-80M0-18L28-55M0-14L-20-49" stroke="#4d7452" stroke-width="3" fill="none"/>
 ${tile(10, (i) => `<path transform="translate(${i % 2 ? 5 : -5} ${-35 - i * 5}) rotate(${(i % 2 ? -1 : 1) * (24 + ((i * 17) % 70))})" d="M-1 0Q-21-20 0-35Q14-19 1 1" fill="${['#618752', '#7da462', '#3f714f', '#9bb96d'][i % 4]}"/>`)}
 <path d="M-19-25H19L14-1Q0 4-14-1Z" fill="${clay}"/><path d="M-20-28H20v6H-20Z" fill="#fff0d8"/><path d="M2-22h17l-5 21-12 2Z" fill="#6b4834" opacity=".19"/>
 </g>`
}
function outside(
  x: number,
  y: number,
  w: number,
  h: number,
  tall: boolean,
  number: number,
  trim: string,
  drape: string,
) {
  return `<g transform="translate(${x} ${y})">
 <rect x="-9" y="-7" width="${w + 18}" height="${h + 16}" fill="#7d6758" opacity=".25"/>
 <rect x="-6" y="-5" width="${w + 12}" height="${h + 12}" fill="${trim}"/>
 <rect width="${w}" height="${h}" fill="url(#air)"/>
 <path d="M8 51Q18 44 27 45C33 23 56 28 60 41Q74 38 82 51Z" fill="#fff" opacity=".8"/>
 ${tile(7, (i) => {
   const bh = h * (0.26 + (((i + number) * 37) % 31) / 100)
   return `<g transform="translate(${(i * w) / 7} ${h - bh})"><rect width="${w / 7}" height="${bh}" fill="${['#afc3c9', '#fff6d9', '#cadadc'][i % 3]}"/>
 ${tile(Math.floor((bh - 8) / 14), (j) => `<path d="M5 ${9 + j * 14}h${w / 7 - 11}" stroke="#8ea8b2" stroke-width="5" opacity=".64"/>`)}</g>`
 })}
 ${tile(12, (i) => `<ellipse cx="${15 + (i * (w - 30)) / 11}" cy="${h - (tall ? 38 : 21) - ((i * 31) % 21)}" rx="15" ry="19" fill="${['#95b881', '#c1d789', '#7daa77'][i % 3]}"/>`)}
 <path d="M0 ${h - 37}h${w}" stroke="#62767e" stroke-width="4"/>
 ${tile(10, (i) => `<path d="M${(w * i) / 10} ${h - 36}v36" stroke="#7b8885" stroke-width="2"/>`)}
 <path d="M0 0h${w}v${h}H0ZM${w / 2} 0v${h}M0 23h${w}" fill="none" stroke="${trim}" stroke-width="6"/>
 <path d="M${w * 0.08} 25H${w * 0.38}L4 ${h * 0.69}Z M${w * 0.84} 26H${w * 0.98}L${w * 0.52} ${h * 0.94}V${h * 0.6}Z" fill="#fff" opacity=".26"/>
 <path d="M-24 -12H${w + 24}" stroke="#745d4d" stroke-width="4"/>
 ${[-1, 1]
   .map(
     (sign) => `<g transform="translate(${sign === 1 ? 0 : w} 0) scale(${sign} 1)">
 <path fill="${drape}" d="M-18-11H37L18 ${h * 0.66}l8 ${h * 0.43}q-21 4-49 0Z"/>
 <path fill="#fff9ea" opacity=".68" d="M9-11H38L17 ${h * 0.66}l10 ${h * 0.43}h-17l-6-75Z"/>
 <path d="M-5 -9L-12 ${h + 9}M13-9Q-1 ${h * 0.4} 2 ${h + 10}" stroke="#716760" stroke-width="4" fill="none" opacity=".15"/>
 </g>`,
   )
   .join('')}
 </g>`
}

export function roomArt(variant: number) {
  const n = Math.max(0, Math.min(19, Math.floor(variant) || 0))
  const [wall, shade, wood, dark, linen, accent, deep, pop] = palettes[n % 5]!
  const mirror = n % 4 === 1 || n % 4 === 3
  const tall = n % 3 !== 1
  const lounge = n % 4 === 3 || n % 5 === 1
  const left = n % 3 === 0 ? 137 : 173
  const h = tall ? 194 : 124
  const sun = `<g opacity=".36" fill="#fff6cc">
 <path d="M${left} 240h99L128 420H-50Z M${left + 109} 240h99L286 420H146Z"/>
 </g>`
  const bed = `<g>
 <path d="M325 247l173-10 179 85v82L367 387Z" fill="#583722" opacity=".21"/>
 <path fill="${dark}" d="M332 203q0-9 12-10h139q13 1 13 11v62l140 67v45H364l-32-137Z"/>
 <path d="M338 247h141l154 79v33H363Z" fill="${wood}"/>
 <path d="M335 247q-9-26 10-28l134-3q21 0 40 17l112 64q11 7 4 37l-263 4q-16-4-16-16Z" fill="url(#fabric)"/>
 <path d="M331 233q9-13 32-14l120 2 56 33-181 19Z" fill="${linen}"/>
 <path d="M351 213q-6-4 2-9 24-6 57 0l13 24q0 10-62 8Z" fill="#dbcebd"/>
 <path d="M345 207q14-13 60-6l11 23q-6 9-55 8Z" fill="#fffefa"/>
 <path d="M414 205q10-9 53-5l24 22-64 6Z" fill="#fcf9ee"/>
 <path d="M349 245Q445 232 508 241l93 52-235 5Z" fill="${linen}"/>
 <path d="M353 250L515 242 642 303q8 16 3 52l-276 2q-10-2-11-23Z" fill="url(#cover)"/>
 <path d="M353 251L516 241 642 303q-48-7-98-1l-170 7-11 22Z" fill="${accent}"/>
 <path d="M364 295Q448 285 603 286M364 283q63-5 103-4" stroke="${linen}" opacity=".65" fill="none" stroke-width="5"/>
 <path d="M417 246l23 40m27-7 9 22m39-50 51 38M398 313l4 37" fill="none" stroke="#fff" opacity=".18" stroke-width="5"/>
 <path d="M348 252q45-14 174-9l18 9q-116-7-187 12Z" fill="#fff9e8"/>
 </g>`
  const sofa = `<g transform="translate(0 10)">
 <path fill="#442f28" opacity=".18" d="M326 265l165-36 158 73-152 49Z"/>
 <path d="M339 259v20m121 33v23m146-45v22" stroke="${dark}" stroke-width="11"/>
 <path d="M340 179q-3-12 24-15l108-5 139 52v78l-151 36-118-60Z" fill="url(#cover)"/>
 <path d="M345 224l122-12 124 44-139 33Z" fill="${accent}"/>
 <path d="M377 205l2-43q-1-15 21-9l63 19-3 58Zm97 27 1-55q4-7 19-2l67 23v62Z" fill="${accent}"/>
 <path d="M354 224l3-38q21-6 43 7l8 42Z" fill="${linen}"/>
 <path d="M421 224l8-34 33 17-3 35Z" fill="${pop}"/>
 <path d="M497 263l14-53 43 17-8 48Z" fill="${linen}"/>
 <path d="M460 322v-64q0-9 20-15l106-23q27-6 27 10v60Z" fill="${deep}"/>
 <path d="M460 260l123-28q27-5 30-1" fill="none" stroke="${accent}" stroke-width="8"/>
 </g>`
  const desk = `<g>
 <path d="M-20 325l119-61 115 17-109 73Z" fill="${dark}" opacity=".18"/>
 <path d="M117 222v48m73-53v59M19 266v100M104 268v88" stroke="${dark}" stroke-width="8"/>
 <path d="M-3 252l97-55h111v12l-89 59H-3Z" fill="${dark}"/>
 <path d="M-8 255l103-57h110l-90 58Z" fill="${wood}"/>
 <path d="M-8 255l103-57h32L38 255Z" fill="#ffe8ba" opacity=".58"/>
 <path d="M54 206l49-13 15 32-49 11Z" fill="#2b3e46"/>
 <path d="M59 208l41-11 12 26-40 9Z" fill="#90bdc9"/>
 <path d="M69 236l49-12 34 6-46 13Z" fill="#e9e6dd"/>
 <path d="M9 285l92 1v62l-92 7Z" fill="${wood}"/><path d="M48 298h19m-19 29h19" stroke="${dark}" stroke-width="3"/>
 <path d="M19 314h73" stroke="${dark}" opacity=".42"/>
 <path d="M141 297l-3 49m47-49 10 42m10-65 13 46" stroke="#614a38" stroke-width="5"/>
 <path d="M118 286l30-20h57l-16 29-57 3Z" fill="${deep}"/>
 <path d="M177 307l10-66q4-10 31-8l-5 26-30 39Z" fill="${dark}"/>
 <path d="M168 240q6-14 58-11l-6 31q-26 1-54 13Z" fill="${accent}"/>
 ${plant(160, 210, 0.39, linen)}
 </g>`
  const table = `<g transform="translate(${lounge ? 25 : 0} ${lounge ? -24 : 0})">
 <ellipse cx="273" cy="378" rx="98" ry="17" fill="#694930" opacity=".16"/>
 <path d="M226 338l-8 46m109-44 8 42m-60-23v39" stroke="${dark}" stroke-width="8"/>
 <ellipse cx="272" cy="336" rx="85" ry="28" fill="${dark}"/>
 <ellipse cx="272" cy="329" rx="85" ry="28" fill="#ebc598"/>
 <path d="M221 329l39-10 34 14-44 11Z" fill="#fff9ec"/><path d="M215 326l39-11 34 14-43 11Z" fill="${accent}"/>
 <path d="M298 306h20v20h-20Z" fill="${linen}"/><ellipse cx="308" cy="306" rx="10" ry="3.5" fill="#804835"/><path stroke="${linen}" d="M317 311q15-2 1 11" fill="none" stroke-width="4"/>
 </g>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420">
 <defs>
 ${grad('wall', linen, wall)}${grad('side', shade, wall)}${grad('floor', '#f7deb7', wood, 0)}${grad('fabric', linen, '#d8c7b5', 0)}${grad('cover', accent, deep, 0)}
 ${grad('air', n % 4 === 2 ? '#fbcaa3' : '#86c4e4', '#f6f4d9', 0)}
 </defs>
 <g transform="${mirror ? 'translate(640 0) scale(-1 1)' : 'translate(0 0)'}">
 <path fill="url(#wall)" d="M0 0h640v420H0Z"/>
 <path fill="${shade}" d="M0 0h114v242L0 324Z"/>
 <path fill="url(#side)" d="M522 0v240l118 84V0Z"/>
 <path fill="#fff9ea" d="M28 0h563l-69 15H114Z"/>
 <path fill="url(#floor)" d="M0 319l114-82h408l118 82v101H0Z"/>
 ${tile(15, (i) => `<path d="M${-30 + i * 45} 237L${-412 + i * 102} 424" stroke="${dark}" stroke-opacity=".18" stroke-width="1.5"/>`)}
 <path d="M0 313l114-78h408l118 78" fill="none" stroke="${wood}" stroke-width="7"/>
 <path d="M0 323h640M0 379h640M70 274h500" stroke="${dark}" stroke-opacity=".11"/>
 ${outside(left, 38, 195, h, tall, n, dark, n % 2 === 1 ? accent : linen)}
 ${sun}
 <g transform="translate(402 54)"><rect x="3" y="4" width="64" height="86" fill="${dark}" opacity=".22"/><rect width="64" height="86" fill="#fff9e6" stroke="${dark}" stroke-width="4"/><circle cx="37" cy="32" r="16" fill="${pop}"/><path d="M8 53L20 39 42 50 56 40V76H8Z" fill="${accent}"/><path d="M8 58Q28 44 56 63v13H8Z" fill="${deep}"/></g>
 <g transform="translate(10 102) skewY(-19)"><rect y="13" width="88" height="7" fill="${dark}"/>
 ${tile(7, (i) => `<rect x="${i * 8 + 4}" y="${-14 - ((i * 11) % 15)}" width="7" height="${27 + ((i * 11) % 15)}" fill="${[pop, accent, dark, linen][i % 4]}"/>`)}
 ${plant(73, 12, 0.35, '#bc6d47')}</g>
 <path d="M320 0v61" stroke="${dark}" stroke-width="3"/>
 <ellipse cx="320" cy="78" rx="43" ry="7" fill="#fff4be"/>
 <path d="M277 77q7-25 43-25t43 25Z" fill="${n % 3 ? linen : deep}"/>
 <path d="M315 52V43h10v9" fill="${dark}"/>
 ${plant(490, 247, 1.05, linen)}
 <ellipse cx="287" cy="341" rx="202" ry="72" fill="${linen}" opacity=".84"/>
 <ellipse cx="287" cy="341" rx="186" ry="63" fill="none" stroke="${shade}" stroke-width="3"/>
 ${lounge ? sofa : bed}
 ${desk}${table}
 ${n % 3 === 1 ? plant(595, 395, 1.7, '#c7855e') : plant(26, 423, 1.22, '#d9865d')}
 </g></svg>`
}
