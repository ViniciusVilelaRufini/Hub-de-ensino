// O topo das telas fora do vídeo: a marca, as quatro áreas do site e o que a tela quiser juntar.
import { ehNuvem } from '../chavesNuvem'
import { supabaseConfigurado } from '../supabase'
import { SeletorDeTema } from './SeletorDeTema'
import { useMarcador } from './useMarcador'
import { useRef, type ReactNode } from 'react'

const PAGINAS_BASE = [
  ['/', 'Início'],
  ['/biblioteca', 'Biblioteca'],
  ['/recomendados', 'Recomendados'],
  ['/hoje', 'Revisão do dia'],
  ['/conectar', 'Conectar IA'],
] as const

type Endereco = (typeof PAGINAS_BASE)[number][0] | '/entrar'

export function Cabecalho({ atual, children }: { atual?: Endereco; children?: ReactNode }) {
  const paginas: readonly (readonly [Endereco, string])[] =
    ehNuvem() || supabaseConfigurado() ? [...PAGINAS_BASE, ['/entrar', 'Entrar']] : PAGINAS_BASE
  const menu = useRef<HTMLElement>(null)
  useMarcador(menu, atual)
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
        <nav ref={menu} aria-label="Principal">
          {paginas.map(([endereco, nome]) => (
            <a key={endereco} className="link-do-topo" href={endereco} aria-current={endereco === atual ? 'page' : undefined}>
              {nome}
            </a>
          ))}
          {/* Cada tela tem o seu topo: na troca, é o navegador que leva o traço de um ao outro. */}
          <span className="marca-do-menu" aria-hidden="true" />
        </nav>
        {children}
      </div>
    </header>
  )
}
