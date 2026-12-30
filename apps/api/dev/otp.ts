import { currentOtp } from './local.js'
import { db } from '../src/db.js'
console.log('Local admin · 30s TOTP', await currentOtp())
await db.$disconnect()
