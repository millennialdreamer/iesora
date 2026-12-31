import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { inkNames, looks, palettes } from '@iesora/shared'

const sheet = readFileSync('src/looks/looks.css', 'utf8')
/** Every variable the sheet gives a look, in the order a browser applies them. */
function onWeb(look: string, dark: boolean) {
  const found: Record<string, string> = {}
  const plain = [':root', `:root[data-look='${look}']`]
  const night = [":root[data-theme='dark']", `:root[data-theme='dark'][data-look='${look}']`]
  for (const layer of [...plain, ...(dark ? night : [])])
    for (const [, names, body] of sheet.matchAll(/^(:root[^{]*)\{([^}]*)\}/gm))
      if (
        names!
          .split(',')
          .map((x) => x.trim())
          .includes(layer)
      )
        for (const [, name, value] of body!.matchAll(/--([\w-]+):\s*(#[\da-f]+)/g)) found[name!] = value!
  return found
}
const long = (hex = '') => (hex.length < 6 ? '#' + [...hex.slice(1)].map((c) => c + c).join('') : hex)

test('the app and the website show the same colours in every look, by day and by night', () => {
  for (const look of looks)
    for (const dark of [false, true]) {
      const web = onWeb(look, dark)
      for (const name of inkNames)
        expect(palettes[look][dark ? 1 : 0][name], `${look} ${dark ? 'night' : 'day'} --${name}`).toBe(
          long(web[name]),
        )
    }
})
