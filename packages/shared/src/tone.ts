import type { InkName } from './palette.js'

export type Tone = 'text' | 'surface' | 'line'
/** Which colour of the palette a plain colour stands for, judged by hue, lightness and what it paints. */
export function toneName(hex: string, kind: Tone): { name: InkName; alpha: number } {
  if (hex === 'white') hex = '#ffffff'
  if (hex === 'black') hex = '#000000'
  let h = hex.slice(1)
  if (h.length < 6) h = [...h].map((c) => c + c).join('')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]
  const alpha = h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = max - min,
    l = (max + min) / 2
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0
  const hue = !d
    ? 0
    : 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4)
  const green = hue > 135 && hue < 190 && s > 0.3,
    warm = (hue < 38 || hue > 345) && s > 0.45
  let name: InkName
  if (kind === 'text')
    name =
      l > 0.9
        ? 'on'
        : warm && l < 0.72
          ? 'hot-text'
          : green && s > 0.55 && l < 0.45
            ? 'link'
            : l < 0.25
              ? 'ink'
              : l < 0.36
                ? 'sub'
                : l < 0.66
                  ? 'muted'
                  : 'faint'
  else if (kind === 'surface')
    name =
      l > 0.985
        ? 'panel'
        : warm && l < 0.75
          ? 'hot'
          : warm && l > 0.88
            ? 'hot-tint'
            : l > 0.955
              ? 'paper'
              : l > 0.86
                ? green
                  ? 'tint'
                  : 'paper'
                : l > 0.6
                  ? green
                    ? 'brand-soft'
                    : 'line-strong'
                  : green && s > 0.5
                    ? 'brand'
                    : l < 0.35
                      ? 'slab'
                      : 'muted'
  else
    name =
      l > 0.985
        ? 'panel'
        : warm && l < 0.75
          ? 'hot'
          : l > 0.8
            ? 'line'
            : l > 0.55
              ? 'line-strong'
              : green
                ? 'brand'
                : 'ink'
  return { name, alpha }
}
