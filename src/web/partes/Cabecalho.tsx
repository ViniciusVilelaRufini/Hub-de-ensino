// O topo das telas fora do vídeo: a marca, as quatro áreas do site e o que a tela quiser juntar.
import { SeletorDeTema } from './SeletorDeTema'
import type { ReactNode } from 'react'

const PAGINAS = [
  ['/', 'Início'],
  ['/biblioteca', 'Biblioteca'],
  ['/recomendados', 'Recomendados'],
  ['/hoje', 'Revisão do dia'],
  ['/conectar', 'Conectar IA'],
] as const

export function Cabecalho({ atual, children }: { atual?: (typeof PAGINAS)[number][0]; children?: ReactNode }) {
  return (
    <header className="topo-de-entrada">
      <div>
        <div className="marca-e-tema">
          <a className="marca" href="/">
            <span aria-hidden="true" />
            Hub de ensino
          </a>
          <SeletorDeTema />
        </div>
        <nav aria-label="Principal">
          {PAGINAS.map(([endereco, nome]) => (
            <a key={endereco} className="link-do-topo" href={endereco} aria-current={endereco === atual ? 'page' : undefined}>
              {nome}
            </a>
          ))}
        </nav>
        {children}
      </div>
    </header>
  )
}
