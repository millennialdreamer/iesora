import assert from 'node:assert/strict'
import { test } from 'node:test'
import { costNote, enums, splitCosts, type Breakdown, type Lang } from '@iesora/shared'
import { calculateItems, sumCosts } from '@iesora/shared'
import { fixtureFees } from '../prisma/places.js'
import { rows } from '../prisma/rooms.js'

const langs: Lang[] = ['zh', 'ja', 'en']
test('Cost guide · every fee code is explained in each language', () => {
  for (const code of enums.CostCode)
    for (const lang of langs)
      assert(costNote({ code, months: undefined, amount: 1 }, undefined, lang).length > 10)
})
test('Cost guide · split always equals the total, including unconfirmed items', () => {
  for (const [i, row] of rows.entries()) {
    const fees: Breakdown = sumCosts(calculateItems(row[9], fixtureFees(i, row[9], row[10])))
    const parts = splitCosts(fees, 'zh')
    assert.equal(
      parts.reduce((n, x) => n + x.amount, 0),
      fees.total,
    )
    assert.equal(parts[0]!.amount, row[9] + row[10])
  }
})
test('Cost guide · consent notice only above 0.55 months of rent', () => {
  const says = (months: number | undefined, amount: number) =>
    costNote({ code: 'agencyFee', months, amount }, 76000, 'zh').includes('同意')
  assert.equal(says(0.55, 41800), false)
  assert.equal(says(undefined, 41800), false)
  assert.equal(says(1.1, 83600), true)
  assert.equal(says(undefined, 83600), true)
})
test('Cost guide · a home without a deposit says so', () => {
  assert.match(costNote({ code: 'deposit', months: 0, amount: 0 }, 68000, 'zh'), /不收押金/)
  assert.match(costNote({ code: 'deposit', months: 1, amount: 68000 }, 68000, 'zh'), /剩下的退回/)
})
