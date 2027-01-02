import { Platform } from 'react-native'
import { File, Paths } from 'expo-file-system'
import { readDevice } from '../device'
import { createHistory } from './history'

const key = 'iesora.experience.v1'
const file = () => new File(Paths.document, key + '.json')
const browser = Platform.OS === 'web'
export const history = createHistory(
  {
    get: () => (browser ? localStorage.getItem(key) : file().exists ? file().textSync() : null),
    put: (value) => {
      if (browser) {
        localStorage.setItem(key, value)
        return
      }
      const target = file()
      if (!target.exists) target.create()
      target.write(value)
    },
  },
  () => readDevice().language ?? 'zh',
)
