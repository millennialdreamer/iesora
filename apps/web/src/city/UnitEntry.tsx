import { lazy, useEffect } from 'react'
import { cityPropertyId } from '@iesora/shared'
import { sitePath } from '../sitePaths'

const Street = lazy(() => import('./Unit'))
/** 2.0 bookmarks use a zero-based integer. Keep old links on the current detail screen. */
export default function UnitEntry({ id }: { id: number }) {
  const street = new URLSearchParams(location.search).has('street')
  useEffect(() => {
    if (street) return
    history.replaceState({}, '', sitePath('/rent/' + cityPropertyId(id)))
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, [id, street])
  return street ? <Street id={id} /> : null
}
