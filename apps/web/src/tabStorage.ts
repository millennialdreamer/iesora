// Embedded browsers may disable storage. Map selection and comparison still work in memory.
const scratch = new Map<string, string>()
export const tabStorage = {
  getItem(key: string) {
    try {
      return sessionStorage.getItem(key) ?? scratch.get(key) ?? null
    } catch {
      return scratch.get(key) ?? null
    }
  },
  setItem(key: string, value: string) {
    scratch.set(key, value)
    try {
      sessionStorage.setItem(key, value)
    } catch {
      /* In-memory tab only. */
    }
  },
}
