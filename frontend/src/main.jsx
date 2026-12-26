import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import './index.css'
import router from './router.jsx'
import { reloadForNewVersion } from './utils/staleBuild'
import { PRERENDERED_PATHS } from './seo/seoData'
import { initAdTracking } from './utils/adSource'

// Anuncios de Google → WhatsApp: marca " (G)" en el mensaje y cuenta el clic.
initAdTracking()

// Android/Chrome: guardar el aviso de instalación de la app (PWA) para que el
// botón "Instalar app" del portal lo pueda disparar cuando el usuario quiera.
// Versión nueva subida con la app abierta: Vite avisa que no pudo cargar un
// archivo viejo → se recarga para traer la versión nueva (una vez cada 30 s).
window.addEventListener('vite:preloadError', (e) => {
  if (reloadForNewVersion()) e.preventDefault()
})

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  window.__ntInstallPrompt = e
  window.dispatchEvent(new Event('nt-install-ready'))
})

const root = document.getElementById('root')
const app = (
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>
)

// Solo se hidrata cuando el HTML servido corresponde a la ruta actual.
// En rutas no prerenderizadas (ej. /reseller/:id) el servidor devuelve el
// home prerenderizado: se descarta ese markup y se renderiza desde cero
// (index.html lo mantiene oculto con la clase spa-boot hasta el montaje).
const PRERENDERED = PRERENDERED_PATHS
const path = location.pathname.replace(/\/+$/, '') || '/'
const isPrerenderedRoute = PRERENDERED.includes(path)

if (root.dataset.serverRendered === 'true' && isPrerenderedRoute) {
  hydrateRoot(root, app)
} else {
  if (root.dataset.serverRendered === 'true') root.innerHTML = ''
  createRoot(root).render(app)
}
