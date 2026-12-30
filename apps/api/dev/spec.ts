import { mkdir, writeFile, readFile } from 'node:fs/promises'
import SwaggerParser from '@apidevtools/swagger-parser'
import '../src/app.js'
import { openApi } from '../src/openapi.js'
const target = new URL('../../../docs/', import.meta.url)
const doc = openApi()
const body = JSON.stringify(doc, null, 2) + '\n'
await SwaggerParser.validate(JSON.parse(body), { resolve: { external: false } })
const file = new URL('openapi.json', target)
if (process.argv.includes('--check')) {
  if ((await readFile(file, 'utf8')) !== body)
    throw Error('The OpenAPI document is stale. Run npm run openapi')
} else {
  await mkdir(target, { recursive: true })
  await writeFile(file, body)
}
console.log(
  'Validated OpenAPI 3.0.3 • ' +
    Object.values(doc.paths).reduce((n, p) => n + Object.keys(p).length, 0) +
    ' HTTP routes',
)
