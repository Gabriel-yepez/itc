import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'

// Fuente servida desde el propio sitio (la CSP de producción no permite CDNs externos).
import '@fontsource-variable/archivo/wdth.css'
import './index.css'

import App from './App.tsx'

const raiz = document.getElementById('root')
if (!raiz) throw new Error('No se encontró el elemento #root')

createRoot(raiz).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
