import type { Aula } from '../../shared/tipos'

export const TIPOS: Record<Aula['fontes'][number]['tipo'], string> = {
  diretriz: 'Diretriz',
  'revisao-sistematica': 'Revisão sistemática',
  revisao: 'Revisão',
  estudo: 'Estudo',
  'sem-revisao-por-pares': 'Ainda sem revisão por pares',
}

/** Revista, ano e tipo; o que ninguém revisou leva destaque de aviso. */
export function DadosDoArtigo({ artigo }: { artigo: Pick<Aula['fontes'][number], 'revista' | 'ano' | 'tipo'> }) {
  return (
    <span className={artigo.tipo === 'sem-revisao-por-pares' ? 'sem-revisao' : undefined}>
      {[artigo.revista, artigo.ano, TIPOS[artigo.tipo]].filter(Boolean).join(' · ')}
    </span>
  )
}

/** Os artigos que sustentam a cena. A IA leu só o resumo de cada um. */
export function Fontes({ fontes, aoAbrir }: { fontes: Aula['fontes']; aoAbrir?: () => void }) {
  if (fontes.length === 0) return null
  return (
    <details className="fontes">
      <summary
        onClick={(e) => {
          // O clique chega antes de o bloco mudar.
          if (!(e.currentTarget.parentElement as HTMLDetailsElement).open) aoAbrir?.()
        }}
      >{`Baseado em ${fontes.length} ${fontes.length === 1 ? 'artigo' : 'artigos'}`}</summary>
      <p>Com base no resumo de cada artigo, não no texto completo.</p>
      <ul>
        {fontes.map((f) => (
          <li key={f.id}>
            <a href={f.url} target="_blank" rel="noopener noreferrer">
              {f.titulo}
            </a>
            <DadosDoArtigo artigo={f} />
          </li>
        ))}
      </ul>
    </details>
  )
}
