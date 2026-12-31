import { samplePhotos } from '@iesora/shared'

/** Sample pictures of a made-up home, always the same ones for the same home. */
export const photosOf = (id: number) => {
  let h = Math.imul(id + 1, 0x9e3779b1)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  return samplePhotos({ art: 21 + (((h ^ (h >>> 13)) >>> 0) % 997) })
}
