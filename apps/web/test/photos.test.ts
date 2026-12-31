import { existsSync } from 'node:fs'
import { expect, test } from 'vitest'
import { homeGallery, samplePhotos } from '@iesora/shared'

test('sample homes show real photos and every file is there', () => {
  const covers = new Set<string>()
  for (let art = 1; art <= 20; art++) {
    const photos = samplePhotos({ art })
    expect(photos.map((x) => x.kind)).toEqual(['room', 'kitchen', 'bath', 'building'])
    covers.add(photos[0]!.large)
    for (const x of photos)
      for (const file of [x.large, x.small])
        expect(existsSync(new URL('../public' + file, import.meta.url)), file).toBe(true)
  }
  expect(covers.size).toBe(20)
})
test('a listing an agent entered without photos never borrows one', () => {
  expect(samplePhotos({ art: 0 })).toEqual([])
  expect(homeGallery({ art: 0, layout: '1K' }).map((x) => x.kind)).toEqual(['plan'])
})
