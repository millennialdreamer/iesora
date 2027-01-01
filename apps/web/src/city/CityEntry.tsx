import { useEffect } from 'react'
import { cityQuery } from '@iesora/shared'
import { sitePath } from '../sitePaths'
import { fromHash } from './want'

/** Old bookmarks may contain addresses. Import into this history entry only, never an API query or a saved search. */
export default function CityEntry() {
  useEffect(() => {
    const from = location.hash.length > 1 ? cityQuery.cityPreferences(fromHash(location.hash)) : undefined
    // A directory redirect on refresh discards history.state on some static hosts.
    history.replaceState(from ? { iesoraCity: from } : {}, '', sitePath('/explore/'))
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, [])
  return null
}
