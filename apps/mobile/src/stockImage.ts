import type { ImageSourcePropType } from 'react-native'
import { MAP } from './session'

// The browser preview still requests the shared Web assets.
export function stockImage(path: string): ImageSourcePropType {
  return { uri: MAP.replace(/\/+$/, '') + path }
}
