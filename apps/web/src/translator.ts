/** Chrome and Edge can translate on the device itself: nothing is sent anywhere and no key is needed. */
type Pair = { sourceLanguage: string; targetLanguage: string }
type Engine = { translate(text: string): Promise<string> }
type Api = { availability(p: Pair): Promise<string>; create(p: Pair): Promise<Engine> }
const api = () => (globalThis as { Translator?: Api }).Translator
const engines = new Map<string, Promise<Engine>>()
export const canTranslate = () => !!api()
export async function translate(text: string, targetLanguage: string, sourceLanguage = 'ja') {
  const t = api()
  if (!t) throw Error('unsupported')
  const pair = { sourceLanguage, targetLanguage },
    key = sourceLanguage + '>' + targetLanguage
  if (!engines.has(key)) {
    const made = t.create(pair)
    engines.set(key, made)
    made.catch(() => engines.delete(key))
  }
  return (await engines.get(key)!).translate(text)
}
/** Kana settles it; Chinese and Japanese otherwise share characters. */
export const languageOf = (s: string) =>
  /[\u3040-\u30ff]/.test(s) ? 'ja' : /[\u4e00-\u9fff]/.test(s) ? 'zh' : 'en'
