export type AtlasBudget = {
  initialMax?: number
  campusMax?: number
  bounds?: { south: number; west: number; north: number; east: number }
}

export type AtlasRow = {
  id: string
  lat: number
  lng: number
  monthly: number
  initialTotal?: number
  unconfirmedCount?: number
  commute?: { walkMin: number }
}

export type RankedHomes<T> = {
  fit: T[]
  over: T[]
  unknown: T[]
  visible: T[]
  nextMax?: number
  nextCount: number
}

type InitialCostRow = Pick<AtlasRow, 'initialTotal' | 'unconfirmedCount'>

/** NaN and infinite limits behave as "no limit". */
function activeLimit(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) ? value : undefined
}

/** Move-in total, only when it is valid and every cost item is confirmed. */
export function knownInitial(row: InitialCostRow): number | undefined {
  const total = row.initialTotal
  if (total === undefined || !Number.isFinite(total) || total < 0) return undefined
  if ((row.unconfirmedCount ?? 0) > 0) return undefined
  return total
}

/** Signed remainder (ceiling - total); negative means over budget. */
export function budgetGap(row: InitialCostRow, ceiling?: number): number | undefined {
  const total = knownInitial(row)
  const limit = activeLimit(ceiling)
  return total === undefined || limit === undefined ? undefined : limit - total
}

function isInScope(row: AtlasRow, budget: AtlasBudget): boolean {
  const campusMax = activeLimit(budget.campusMax)
  if (campusMax !== undefined) {
    // Walking time to campus only; a missing commute cannot satisfy the limit.
    const walkMin = row.commute?.walkMin
    if (walkMin === undefined || !Number.isFinite(walkMin) || walkMin < 0 || walkMin > campusMax)
      return false
  }

  const bounds = budget.bounds
  return (
    bounds === undefined ||
    (row.lat >= bounds.south && row.lat <= bounds.north && row.lng >= bounds.west && row.lng <= bounds.east)
  )
}

/**
 * Groups homes by initial-cost fit. Monthly rent and other filters are already
 * applied by the API, whose order is preserved in `fit` and `unknown`.
 */
export function rankHomes<T extends AtlasRow>(rows: readonly T[], budget: AtlasBudget): RankedHomes<T> {
  const ceiling = activeLimit(budget.initialMax)
  const fit: T[] = []
  const unknown: T[] = []
  const overPriced: { row: T; total: number }[] = []

  for (const row of rows) {
    if (!isInScope(row, budget)) continue

    const total = knownInitial(row)
    if (total === undefined) unknown.push(row)
    else if (ceiling === undefined || total <= ceiling) fit.push(row)
    else overPriced.push({ row, total })
  }

  // ES2022 sort is stable, so equal totals keep API order.
  overPriced.sort((a, b) => a.total - b.total)
  const over = overPriced.map(({ row }) => row)

  const result: RankedHomes<T> = {
    fit,
    over,
    unknown,
    visible: [...fit, ...over, ...unknown],
    nextCount: 0,
  }

  // The smallest ceiling that unlocks more homes, and how many it unlocks.
  const cheapest = overPriced[0]
  if (cheapest !== undefined) {
    result.nextMax = cheapest.total
    result.nextCount = overPriced.filter(({ total }) => total === cheapest.total).length
  }

  return result
}
