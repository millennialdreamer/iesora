// Freezes the surroundings of the fictional homes for the static demo, which has no server.
// npx tsx scripts/around/samples.mts
import { writeFileSync } from 'node:fs'
import { around } from '../../apps/api/src/around.ts'
import { homePoint } from '../../apps/api/prisma/places.ts'
const list = await Promise.all(Array.from({ length: 20 }, (_, i) => around(homePoint(i).lat, homePoint(i).lng)))
if (list.some((x) => x.flood === undefined)) throw Error('Flood tiles unavailable, try again')
writeFileSync(
  new URL('../../apps/web/src/experience/around.json', import.meta.url),
  '[\n' + list.map((x) => JSON.stringify(x)).join(',\n') + '\n]\n',
)
