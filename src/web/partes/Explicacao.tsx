import { useId, useRef, useState, type ReactNode } from 'react'
import type { Aula, Cena, Nivel } from '../../shared/tipos'
import type { Movimento } from './construcao'
import { marcarTermos } from './marcarTermos'

/** Entra suavemente só se o vídeo está tocando e não houve pulo, decidido na chegada. */
function Trocar({ movimento, children }: { movimento: Movimento; children: ReactNode }) {
  const [entrando] = useState(movimento.tocando && !movimento.pular)
  return <div className={`trocar${entrando ? ' entrando' : ''}`}>{children}</div>
}

/** Os termos do glossário viram botões; o significado abre logo abaixo do texto. */
function TextoComTermos({ texto, glossario }: { texto: string; glossario: Aula['glossario'] }) {
  const [aberto, setAberto] = useState<number | null>(null)
  const botao = useRef<HTMLButtonElement | null>(null)
  const id = useId()
  const pedacos = marcarTermos(texto, glossario)
  const atual = aberto === null ? null : pedacos[aberto]

  return (
    <div
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || aberto === null) return
        setAberto(null)
        botao.current?.focus()
      }}
    >
      <p>
        {pedacos.map((pedaco, i) =>
          typeof pedaco === 'string' ? (
            pedaco
          ) : (
            <button
              key={i}
              type="button"
              className="termo"
              aria-expanded={aberto === i}
              aria-controls={aberto === i ? id : undefined}
              onClick={(e) => {
                botao.current = e.currentTarget
                setAberto(aberto === i ? null : i)
              }}
            >
              {pedaco.termo}
            </button>
          ),
        )}
      </p>
      {atual && typeof atual !== 'string' && (
        <div id={id} role="note" className="significado">
          <p>
            <strong>{atual.termo}</strong> {atual.significado}
          </p>
          <button
            type="button"
            className="botao-leve"
            onClick={() => {
              setAberto(null)
              botao.current?.focus()
            }}
          >
            Fechar
          </button>
        </div>
      )}
    </div>
  )
}

const TIPOS: Record<Aula['fontes'][number]['tipo'], string> = {
  diretriz: 'Diretriz',
  'revisao-sistematica': 'Revisão sistemática',
  revisao: 'Revisão',
  estudo: 'Estudo',
  'sem-revisao-por-pares': 'Ainda sem revisão por pares',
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
            <span>{[f.revista, f.ano, TIPOS[f.tipo]].filter(Boolean).join(' · ')}</span>
          </li>
        ))}
      </ul>
    </details>
  )
}

export function Explicacao({
  cena,
  nivel,
  glossario,
  outroJeito,
  aoTrocarJeito,
  tamanho,
  movimento = { tocando: true, pular: false },
  fontes = [],
  aoAbrirFontes,
}: {
  fontes?: Aula['fontes']
  /** Para a cena não trocar enquanto se lê. */
  aoAbrirFontes?: () => void
  cena: Cena
  nivel: Nivel
  glossario: Aula['glossario']
  outroJeito: boolean
  aoTrocarJeito: () => void
  tamanho: 'medio' | 'grande'
  movimento?: Movimento
}) {
  return (
    <div className={`explicacao explicacao-${tamanho}`}>
      {/* A chave faz a troca de cena ou de texto entrar suavemente. */}
      <Trocar key={`${cena.id} ${nivel} ${outroJeito}`} movimento={movimento}>
        <h3>{cena.titulo[nivel]}</h3>
        <TextoComTermos texto={(outroJeito ? cena.outroJeito : cena.explicacao)[nivel]} glossario={glossario} />
        {cena.naVidaReal && (
          <div className="vida-real">
            <strong>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3.5L22 20.5H2z" />
                <path d="M12 10v4.5M12 17.4v.1" />
              </svg>
              Na vida real
            </strong>
            <span>{cena.naVidaReal}</span>
          </div>
        )}
        <Fontes fontes={fontes.filter((f) => cena.fonteIds.includes(f.id))} aoAbrir={aoAbrirFontes} />
      </Trocar>
      <button type="button" className="botao-leve" onClick={aoTrocarJeito}>
        {outroJeito ? 'Ver explicação original' : 'Não entendi'}
      </button>
    </div>
  )
}
