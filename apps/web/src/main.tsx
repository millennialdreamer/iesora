import { createRoot } from 'react-dom/client'
import { lazy, Suspense } from 'react'
import { App } from './App'
const MapEmbed = lazy(() => import('./atlas/MapEmbed'))
createRoot(document.getElementById('root')!).render(
  location.pathname === '/map/atlas' ? (
    <Suspense fallback={null}>
      <MapEmbed />
    </Suspense>
  ) : (
    <App />
  ),
)
