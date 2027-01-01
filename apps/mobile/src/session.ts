import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'
const host = Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1'
export const API = process.env.EXPO_PUBLIC_API_URL || 'http://' + host + ':4310/api/v1'
export const MAP = process.env.EXPO_PUBLIC_MAP_URL || 'http://' + host + ':5173'
// Web property links never include the app session, personal pin or selected quote.
export const SHARE_ORIGIN = (process.env.EXPO_PUBLIC_SHARE_URL || MAP).replace(/\/+$/, '')
export const localLink = /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|\[::1\])([:/]|$)/i.test(
  SHARE_ORIGIN,
)
const key = 'iesora.v1.mobile'
export async function readToken() {
  if (Platform.OS === 'web') return sessionStorage.getItem(key)
  return SecureStore.getItemAsync(key)
}
export async function storeToken(value: string | null) {
  if (Platform.OS === 'web') {
    if (value) sessionStorage.setItem(key, value)
    else sessionStorage.removeItem(key)
    return
  }
  if (value) await SecureStore.setItemAsync(key, value)
  else await SecureStore.deleteItemAsync(key)
}
