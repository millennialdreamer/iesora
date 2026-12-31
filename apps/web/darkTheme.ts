import type { CSSOptions } from 'vite'
import { nightTone, type Tone } from '@iesora/shared'
import type { AtRule, Declaration, PluginCreator, Rule } from 'postcss'

/** Hand-picked values for variables, which serve as text, surface and line at the same time. */
const tokens: Record<string, string> = {
  '--ink': '#e4eeeb',
  '--at-ink': '#e4eeeb',
  '--pin-ink': '#e4eeeb',
  '--muted': '#9fb3ae',
  '--at-muted': '#a3b7b2',
  '--sub': '#b6c7c2',
  '--deep': '#7fd0bb',
  '--orange': '#1b7a68',
  '--at-green': '#1b7a68',
  '--pine': '#1b7a68',
  '--teal': '#5fc0aa',
  '--line': '#2b3b38',
  '--at-line': '#2b3b38',
  '--sea': '#173029',
  '--paper': '#18211f',
  '--shade': '0 3px 12px #0009, 0 0 0 1px #ffffff14',
}
const named: Record<string, string> = { white: '#ffffff', black: '#000000' }
const role = (prop: string): Tone | undefined =>
  /^(color|fill|stroke|-webkit-text-fill-color)$/.test(prop)
    ? 'text'
    : /^(background(-color|-image)?|text-shadow)$/.test(prop)
      ? 'surface'
      : /^(border|outline)(?!.*(radius|width|style|offset|collapse))/.test(prop)
        ? 'line'
        : undefined
const colours = /#[0-9a-f]{3,8}\b|\b(?:white|black)\b(?![-\w])/gi

/** Adds a dark counterpart after every coloured rule, so both themes always come from one source. */
const dark: PluginCreator<void> = () => ({
  postcssPlugin: 'iesora-dark',
  Once(root) {
    const file = root.source?.input.file ?? ''
    if (file.includes('node_modules')) return
    root.walkRules((rule: Rule) => {
      const parent = rule.parent
      if (parent?.type === 'atrule' && /keyframes|font-face/.test((parent as AtRule).name)) return
      if (rule.selector.includes('data-theme') || rule.selector.includes('dark-map')) return
      const found: { prop: string; value: string; important?: boolean }[] = []
      rule.each((node) => {
        if (node.type !== 'decl') return
        const { prop, value, important } = node as Declaration
        const token = tokens[prop]
        if (token) {
          found.push({ prop, value: token, important })
          return
        }
        const kind = role(prop)
        if (!kind || value.includes('url(')) return
        const changed = value
          .replace(colours, (c) => nightTone(named[c.toLowerCase()] ?? c, kind))
          // One variable serves two jobs: ink is text and button face, pine is button face and link.
          .replace(/var\(--(ink|at-ink|pin-ink|at-green|orange|pine)\)/g, (whole, name: string) =>
            kind === 'surface' && name.endsWith('ink')
              ? '#28584f'
              : kind === 'text' && !name.endsWith('ink')
                ? '#74cdb8'
                : whole,
          )
        // Repeat unchanged colours as well: a dark rule must not lose to an earlier dark rule.
        if (colours.test(value) || /var\(|transparent|inherit|none|^0/.test(value))
          found.push({ prop, value: changed, important })
        colours.lastIndex = 0
      })
      if (!found.length) return
      const theme = ":root[data-theme='dark']"
      const copy = rule.clone({
        nodes: [],
        selectors: rule.selectors.map((s) =>
          s.startsWith(':root')
            ? s.replace(':root', theme)
            : /^html\b/.test(s)
              ? s.replace('html', theme)
              : theme + ' ' + s,
        ),
      })
      for (const d of found) copy.append(d)
      rule.after(copy)
    })
  },
})
dark.postcss = true
/** Vite ships its own copy of the postcss types, so the plugin is handed over in Vite's terms. */
export const css = { postcss: { plugins: [dark()] } } as unknown as CSSOptions
