import type { CSSOptions } from 'vite'
import type { Declaration, PluginCreator, Rule } from 'postcss'

/**
 * Every sheet is written in plain colours. Here each one becomes a variable chosen by what it does,
 * so src/looks/looks.css can set four appearances, by day and by night, in one table.
 */
type Role = 'text' | 'surface' | 'line'
const role = (prop: string): Role | undefined =>
  /^(color|fill|stroke|caret-color|-webkit-text-fill-color)$/.test(prop)
    ? 'text'
    : /^background(-color|-image)?$/.test(prop)
      ? 'surface'
      : /^(border|outline)(?!.*(radius|width|style|offset|collapse|spacing))/.test(prop)
        ? 'line'
        : undefined
/** Older variables, by the job they did. looks.css owns them now, so local copies are dropped. */
const owned = new Set(
  '--ink --muted --sub --orange --deep --line --sea --paper --teal --at-green --at-ink --at-line --at-muted --pin-ink --pine --shade'.split(
    ' ',
  ),
)
const alias = (name: string, kind: Role | undefined) =>
  /^(orange|at-green|pine|teal)$/.test(name)
    ? kind === 'text'
      ? '--link'
      : '--brand'
    : name === 'deep'
      ? kind === 'surface'
        ? '--brand'
        : '--link'
      : /ink$/.test(name)
        ? kind === 'surface'
          ? '--slab'
          : '--ink'
        : /muted$/.test(name)
          ? '--muted'
          : /line$/.test(name)
            ? '--line'
            : name === 'sea'
              ? '--tint'
              : '--' + name
const colours = /#[0-9a-f]{3,8}\b|\b(?:white|black)\b(?![-\w])/gi
export function tone(hex: string, kind: Role) {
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
  let name: string
  if (kind === 'text')
    name =
      l > 0.9
        ? '--on'
        : warm && l < 0.72
          ? '--hot-text'
          : green && s > 0.55 && l < 0.45
            ? '--link'
            : l < 0.25
              ? '--ink'
              : l < 0.36
                ? '--sub'
                : l < 0.66
                  ? '--muted'
                  : '--faint'
  else if (kind === 'surface')
    name =
      l > 0.985
        ? '--panel'
        : warm && l < 0.75
          ? '--hot'
          : warm && l > 0.88
            ? '--hot-tint'
            : l > 0.955
              ? '--paper'
              : l > 0.86
                ? green
                  ? '--tint'
                  : '--paper'
                : l > 0.6
                  ? green
                    ? '--brand-soft'
                    : '--line-strong'
                  : green && s > 0.5
                    ? '--brand'
                    : l < 0.35
                      ? '--slab'
                      : '--muted'
  else
    name =
      l > 0.985
        ? '--panel'
        : warm && l < 0.75
          ? '--hot'
          : l > 0.8
            ? '--line'
            : l > 0.55
              ? '--line-strong'
              : green
                ? '--brand'
                : '--ink'
  return alpha > 0.985
    ? `var(${name})`
    : `color-mix(in srgb, var(${name}) ${Math.round(alpha * 100)}%, transparent)`
}
const plugin: PluginCreator<void> = () => ({
  postcssPlugin: 'iesora-tones',
  Once(root) {
    const file = root.source?.input.file ?? ''
    if (file.includes('node_modules') || file.includes('/looks/')) return
    root.walkRules((rule: Rule) => {
      // Text over a photo sits on its own dark glass. It stays white in every appearance.
      const glass = rule.nodes.some(
        (n) =>
          n.type === 'decl' && /^background/.test(n.prop) && /#0[\da-f]{5}[3-9a-d][\da-f]\b/i.test(n.value),
      )
      rule.each((node) => {
        if (node.type !== 'decl') return
        const decl = node as Declaration
        if (owned.has(decl.prop)) return void decl.remove()
        const kind = role(decl.prop)
        decl.value = decl.value.replace(
          /var\(--([\w-]+)\)/g,
          (_, name: string) => `var(${alias(name, kind)})`,
        )
        if (glass || !kind || decl.value.includes('url(')) return
        decl.value = decl.value.replace(colours, (c) => tone(c.toLowerCase(), kind))
      })
    })
  },
})
plugin.postcss = true
/** Vite ships its own copy of the postcss types, so the plugin is handed over in Vite's terms. */
export const css = { postcss: { plugins: [plugin()] } } as unknown as CSSOptions
