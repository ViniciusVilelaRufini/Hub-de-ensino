import { Demonstracao } from './telas/Demonstracao'

// Enquanto não há tela de início, "/" abre a demonstração.
const ROTAS: Record<string, () => React.JSX.Element> = { '/': Demonstracao, '/demonstracao': Demonstracao }

export function App() {
  const Tela = ROTAS[window.location.pathname.replace(/(?<=.)\/$/, '')]
  if (Tela) return <Tela />
  return (
    <main className="nao-encontrada">
      <h1>Página não encontrada</h1>
      <a href="/demonstracao">Abrir a demonstração</a>
    </main>
  )
}
