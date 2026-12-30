import { tick } from './jobs.js'
import { db } from './db.js'
try {
  console.log(await tick())
} finally {
  await db.$disconnect()
}
