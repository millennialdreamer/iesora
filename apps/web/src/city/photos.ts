import { samplePhotos, cityArt } from '@iesora/shared'
export const photosOf = (id: number) => samplePhotos({ art: cityArt(id) })
