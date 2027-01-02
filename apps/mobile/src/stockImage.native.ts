/// <reference types="expo/types/metro-require" />
import type { ImageSourcePropType } from 'react-native'

// Metro indexes just these project-owned sample assets. User uploads always use the API.
const photos = require.context('../../web/public/photos', false, /\.webp$/)
const rooms = require.context('../../web/public/rooms', false, /\.webp$/)

export function stockImage(path: string): ImageSourcePropType {
  const [, group, file] = path.split('/')
  const assets = group === 'rooms' ? rooms : photos
  return assets<number>('./' + file)
}
