/** How many sample homes the map has. Kept here so a page can check a link before the map data arrives. */
export const HOMES = 9000
/** The home a link asks for, when there is one. */
export function unitId(query: string) {
  const v = new URLSearchParams(query).get('id') ?? ''
  return /^\d{1,4}$/.test(v) && +v < HOMES ? +v : undefined
}
