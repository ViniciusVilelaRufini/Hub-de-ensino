import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/600.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/600.css'
import './estilo.css'
import './telas/entrada.css'
import './partes/partes.css'
import './partes/diagramas/diagramas.css'
import './partes/exercicios/exercicios.css'
import './telas/revisao.css'
import './telas/dia.css'
import './telas/pesquisar.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { acompanharTema } from './tema'

acompanharTema()
createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
