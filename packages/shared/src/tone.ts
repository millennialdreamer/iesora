export type Tone = 'text' | 'surface' | 'line'
/** One rule turns a daytime colour into its night counterpart, on the website and in the app. */
export function nightTone(hex: string, role: Tone) {
  let h = hex.slice(1)
  if (h.length < 6) h = [...h].map((c) => c + c).join('')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]
  const alpha = h.slice(6)
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = max - min
  const l = (max + min) / 2
  let s = d ? d / (1 - Math.abs(2 * l - 1)) : 0
  const hue = !d
    ? 160
    : 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4)
  let next = l
  if (role === 'text') {
    if (l >= 0.62) return hex
    // Near-black ink is ordinary text, so it becomes near-white. Brighter hues keep their colour.
    const ink = l < 0.2
    next = s > 0.45 && !ink ? 0.68 : 0.93 - l * 0.55
    s = Math.min(s, ink ? 0.12 : 0.55)
  } else if (role === 'surface') {
    if (l < 0.55) return l < 0.2 && s > 0.2 ? to(hue, Math.min(s, 0.45), 0.24, alpha) : hex
    // White is the page. Tints sit slightly above it so panels stay visible.
    next = l > 0.995 ? 0.085 : 0.105 + (1 - l) * 0.55
    s = l > 0.995 ? 0.14 : Math.min(s * 0.45, 0.32)
  } else {
    if (l < 0.55) return hex
    // A coloured outline marks what is selected, so it has to stay visible.
    const marked = l < 0.72 && s > 0.2
    next = marked ? 0.48 : 0.2
    s = Math.min(s * 0.5, marked ? 0.35 : 0.2)
  }
  return to(hue, s, next, alpha)
}
function to(h: number, s: number, l: number, alpha: string) {
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
      .toString(16)
      .padStart(2, '0')
  }
  return '#' + f(0) + f(8) + f(4) + alpha
}
