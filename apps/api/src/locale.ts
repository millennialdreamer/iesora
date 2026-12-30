import { copy, empty } from '@iesora/shared'
import { digest } from './core.js'
import { route } from './http.js'
route(
  'get',
  '/i18n/:locale',
  'public',
  '界面文案与英文回退',
  empty,
  ({ id, req, res }) => {
    const lang = id === 'ja' || id === 'zh' ? id : 'en'
    const strings = Object.fromEntries(Object.entries(copy).map(([k, v]) => [k, v[lang] || v.en]))
    const tag = '"' + digest(JSON.stringify(strings)) + '"'
    res.set({ ETag: tag, 'Cache-Control': 'public, max-age=0, must-revalidate' })
    if (req.get('if-none-match') === tag) {
      res.status(304).end()
      return
    }
    return strings
  },
  'Dictionary',
)
