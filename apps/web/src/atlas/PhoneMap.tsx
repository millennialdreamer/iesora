import { createRoot } from 'react-dom/client'
import '../styles.css'
import './atlas.css'
import '../looks/looks.css'
import '../explore/iesora.css'
import MapEmbed from './MapEmbed'

createRoot(document.getElementById('root')!).render(<MapEmbed />)
