import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'
const host = Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1'
export const API = process.env.EXPO_PUBLIC_API_URL || 'http://' + host + ':4310/api/v1'
export const MAP = process.env.EXPO_PUBLIC_MAP_URL || 'http://' + host + ':5173'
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
