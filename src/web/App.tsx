import { Assistir } from './telas/Assistir'
import { Demonstracao } from './telas/Demonstracao'

export function App() {
  const caminho = window.location.pathname.replace(/(?<=.)\/$/, '')
  // Enquanto não há tela de início, "/" abre a demonstração.
  if (caminho === '/' || caminho === '/demonstracao') return <Demonstracao />

  const video = /^\/assistir\/([A-Za-z0-9_-]{11})$/.exec(caminho)?.[1]
  if (video) return <Assistir videoId={video} busca={window.location.search} />

  return (
    <main className="nao-encontrada">
      <h1>Página não encontrada</h1>
      <a href="/demonstracao">Abrir a demonstração</a>
    </main>
  )
}
