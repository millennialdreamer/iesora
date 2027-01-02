import type { CSSOptions } from 'vite'
import { toneName, type Tone } from '@iesora/shared'
import type { Declaration, PluginCreator, Rule } from 'postcss'

/**
 * Every sheet is written in plain colours. Here each one becomes a variable chosen by what it does,
 * so src/looks/looks.css can set four appearances, by day and by night, in one table.
 */
const role = (prop: string): Tone | undefined =>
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
const alias = (name: string, kind: Tone | undefined) =>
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
export function tone(hex: string, kind: Tone) {
  const { name, alpha } = toneName(hex, kind)
  return alpha > 0.985
    ? `var(--${name})`
    : `color-mix(in srgb, var(--${name}) ${Math.round(alpha * 100)}%, transparent)`
}
const plugin: PluginCreator<void> = () => ({
  postcssPlugin: 'iesora-tones',
  Once(root) {
    const file = root.source?.input.file ?? ''
    if (file.includes('node_modules') || file.includes('/looks/') || file.includes('/studio/')) return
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
