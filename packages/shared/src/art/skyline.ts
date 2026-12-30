// Original vector scenery. Geometry only, no remote image URLs or listing data.
const series = (n: number, draw: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => draw(i)).join('')
const cloud = (x: number, y: number, s: number) =>
  `<path transform="translate(${x} ${y}) scale(${s})" fill="#fff" opacity=".86" d="M0 0q3-7 18-7c2-11 15-15 23-11 7-26 48-30 58 3 8-5 25-1 29 8 16 0 26 3 29 7Z"/>`
const building = (
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  side: string,
  glass: string,
) => {
  const cols = Math.max(1, Math.floor(w / 11)),
    rows = Math.floor((h - 5) / 14)
  return `<g transform="translate(${x} ${y})">
 <path fill="${side}" d="M0 0l11 -5h${w}v${h}H0Z"/>
 <rect width="${w}" height="${h}" fill="${color}"/>
 <rect x="4" y="-6" width="${w * 0.4}" height="6" fill="${color}"/>
 ${series(rows, (r) => series(cols, (c) => `<rect x="${4 + (c * (w - 4)) / cols}" y="${6 + r * 14}" width="${w / cols - 5}" height="7" fill="${glass}" opacity="${(c + r) % 4 === 1 ? 0.39 : 0.72}"/>`))}
 </g>`
}
const tree = (
  x: number,
  y: number,
  s: number,
  shade: string,
  lit: string,
) => `<g transform="translate(${x} ${y}) scale(${s})">
 <path fill="${shade}" d="M-16 5C-46 3-41-33-30-34-40-51-16-68-10-62 2-90 32-67 27-52 47-41 36-30 38-24 54-2 22 10 14 5Z"/>
 <path fill="${lit}" d="M-32-7Q-47-25-30-34C-40-51-16-68-10-62 0-86 24-71 24-59Q8-65 10-47T-8-30Q-5-15-21-18L-32-7Z"/>
 <path d="M0 14v-44m0 26 16-18M0-14l-9-10" fill="none" stroke="#325865" stroke-width="3"/></g>`
const tower = `<g transform="translate(502 30)" fill="none" stroke="#dc5636">
 <path d="M-1 0V80M-5 43h9" stroke-width="2.7"/>
 <path d="M-2 50L-9 103Q-14 160-53 207h17Q0 142 36 207h17Q14 160 9 103L2 50Z" stroke-width="4.5" fill="#f1724a"/>
 <path d="M-6 79h12l2 18H-8Z M-16 138h32l5 13h-42Z" fill="#fff5df" stroke="none"/>
 <path d="M0 50l6 32-11 16 15 22-21 16 27 16-25 15M0 50l-6 32 11 16-15 22 21 16-27 16 25 15" stroke="#fff2d7" stroke-width="2"/>
 <path d="M15 154l19 17-9 9 23 20m-63-46-19 17 9 9-23 20" stroke="#fff1cd" stroke-width="2"/>
 <path d="M0 9v8m0 7v7m0 9v7" stroke="#fff" stroke-width="3"/>
 <path d="M-9 55h18v6H-9zm-9 63h36v12h-36z" fill="#ffbd80" stroke-width="2"/>
 <path d="M-18 124h36M-9 57h18" stroke="#75403d" stroke-width="3"/>
 </g>`
const carriage = (x: number, first = false) => `<g transform="translate(${x} 0)">
 <path d="M0 38V5Q4 0 9 0h145q7 0 7 7v31Z" fill="#e85739" stroke="#a74534"/>
 <path d="M0 27h161v5H0" fill="#fff2d2"/><path d="M3 4h154" stroke="#fff2d2" stroke-width="1.7"/>
 <path d="M12 0v-3h39v3m39 0v-3h44v3" stroke="#667983" stroke-width="2"/>
 ${series(
   4,
   (
     i,
   ) => `<g transform="translate(${11 + i * 38} 0)"><rect y="8" width="22" height="15" rx="2" fill="#204962"/>
 <path d="M2 10H17L9 21H2Z" fill="#678fa1"/><rect x="25" y="7" width="11" height="29" fill="#b0392e"/><rect x="26" y="9" width="9" height="15" rx="1" fill="#264b61"/></g>`,
 )}
 ${first ? '<path d="M0 36V9Q0 2 9 2h17v34Z" fill="#d84b33"/><path d="M1 8h23v16H0" fill="#244860"/><path d="M4 10h12L6 21H2" fill="#64859a"/><path stroke="#fff5d5" stroke-width="3" d="M1 29h5m11 0h5"/>' : ''}
 <path d="M4 38h153" stroke="#233f52" stroke-width="4"/><path d="M12 41h20m96 0h20" stroke="#203647" stroke-width="5"/>
 </g>`

export function skyline() {
  const far = series(20, (i) => {
    const h = 23 + ((i * 71) % 62)
    return building(i * 39 - 10, 224 - h, 32, h, '#aecfdf', '#94b9ce', '#d7eaf0')
  })
  const town = series(11, (i) => {
    const h = 42 + ((i * 193) % 59)
    return building(
      i * 72,
      257 - h,
      48 + ((i * 193) % 23),
      h,
      ['#f9f0db', '#ffdfb4', '#e5ecec'][i % 3]!,
      '#7395a9',
      '#6391a8',
    )
  })
  return `<svg viewBox="0 0 760 316" xmlns="http://www.w3.org/2000/svg">
 <defs>
 <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#99d2ef"/><stop offset=".6" stop-color="#d8eff6"/><stop offset="1" stop-color="#fff2d6"/></linearGradient>
 <linearGradient id="haze"><stop stop-color="#e3f3fb"/><stop offset=".34" stop-color="#e3f3fb" stop-opacity="0"/></linearGradient>
 </defs>
 <rect width="760" height="316" fill="url(#sky)"/>
 <circle cx="610" cy="79" r="42" fill="#ffbd60"/>
 ${cloud(42, 67, 1.1)}${cloud(155, 75, 0.37)}${cloud(339, 55, 0.47)}${cloud(549, 100, 0.58)}${cloud(647, 60, 1.04)}
 <g fill="none" stroke="#456981" stroke-linecap="round" stroke-width="2"><path d="M274 42q5-1 9 4 2-5 8-6m11-11q4 0 7 3 2-4 6-5m84 57q5-2 9 3 2-5 9-6"/></g>
 <path d="M40 204Q201 163 261 101l24-2q57 66 196 105Z" fill="#78a8c7"/>
 <path d="M145 172Q229 136 261 101l24-2 51 43-38-17 5 9-26-16-13 20-2-14-27 21 6-13Z" fill="#f9fcfa"/>
 <path d="M0 209Q84 174 153 191Q205 159 290 185Q353 144 431 165L534 216Z" fill="#92b8d1"/>
 ${cloud(363, 135, 0.73)}
 ${far}${building(658, 111, 34, 112, '#80a6bd', '#638ba5', '#c1dae3')}${building(596, 132, 43, 93, '#f1e7db', '#87a4b3', '#638699')}
 ${tower}${town}
 ${series(16, (i) => tree(i * 51, 263, 0.4 + ((i * 31) % 10) / 14, '#518777', '#94bb76'))}
 <g transform="translate(195 220) rotate(-2)">
 <path d="M0-24h608m-608 9h608" stroke="#547480" stroke-width="1.2"/>
 ${series(4, (i) => `<path d="M${55 + i * 169} 53v-84h20" stroke="#455d66" stroke-width="3.7" fill="none"/>`)}
 <path d="M211-3l17-13 16 13m133 0 17-13 16 13" fill="none" stroke="#334e62" stroke-width="2.8"/>
 ${carriage(64, true)}${carriage(230)}${carriage(396)}${carriage(562)}
 <path d="M0 46h640v14H0" fill="#405e69"/><path stroke="#91a7aa" stroke-width="3" d="M0 48h640"/>
 ${series(5, (i) => `<path fill="#71888f" d="M${i * 152} 60h42l-11 14v72H8V74Z" transform="translate(0 0)"/>`.replace('H8V', 'H' + (i * 152 + 8) + 'V'))}
 </g>
 <path d="M0 300q150-55 280-23l480-8v60H0Z" fill="#8fb7a0"/>
 ${series(20, (i) => tree(i * 40, 336, 0.54 + ((i * 91) % 10) / 23, '#528675', '#a0bf72'))}
 <g fill="#244b55">
 <path d="M632 290l93-35 67 42-4 39-156 1" fill="#fff4d9"/><path d="M604 296l86-44h56l69 40h-75l-33-25-51 29Z"/>
 <path d="M480 311l46-22h46l48 27Z" fill="#ce7752"/><path d="M683 302h23v24h-23Z" fill="#e3925f"/>
 </g>
 ${tree(753, 329, 1.49, '#2d655d', '#539475')}${tree(66, 318, 1.02, '#518777', '#94bb76')}
 <rect width="760" height="316" fill="url(#haze)"/></svg>`
}
