import { useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Aula, Cena, Nivel } from '../../shared/tipos'
import type { Movimento } from './construcao'
import { Fontes } from './Fontes'
import { marcarTermos } from './marcarTermos'

/**
 * O texto se acende de cima para baixo só se o vídeo está tocando e não houve pulo, decidido na
 * chegada. O tempo segue o tamanho do texto: um curto não se arrasta.
 */
function Trocar({ movimento, letras, children }: { movimento: Movimento; letras: number; children: ReactNode }) {
  const [entrando, setEntrando] = useState(movimento.tocando && !movimento.pular)
  // Um salto mostra tudo na hora, mesmo dentro da mesma cena.
  if (entrando && movimento.pular) setEntrando(false)
  const tempo = { '--chegada': `${Math.min(700, 300 + letras * 2)}ms` } as CSSProperties
  return (
    <div className={`trocar${entrando ? ' entrando' : ''}`} style={entrando ? tempo : undefined}>
      {children}
    </div>
  )
}

/** Os termos do glossário viram botões; o significado abre logo abaixo do texto. */
function TextoComTermos({ texto, glossario }: { texto: string; glossario: Aula['glossario'] }) {
  const [aberto, setAberto] = useState<number | null>(null)
  /** O meio do termo, de onde o significado cresce. */
  const [origem, setOrigem] = useState(0)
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
                const termo = e.currentTarget.getBoundingClientRect()
                setOrigem(termo.left + termo.width / 2 - e.currentTarget.closest('p')!.getBoundingClientRect().left)
                setAberto(aberto === i ? null : i)
              }}
            >
              {pedaco.termo}
            </button>
          ),
        )}
      </p>
      {atual && typeof atual !== 'string' && (
        <div key={aberto} id={id} role="note" className="significado" style={{ transformOrigin: `${origem}px 0` }}>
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
  saude = false,
}: {
  /** Em conteúdo de saúde, uma cena sem artigo diz isso. */
  saude?: boolean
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
  const texto = (outroJeito ? cena.outroJeito : cena.explicacao)[nivel]
  const daCena = fontes.filter((f) => cena.fonteIds.includes(f.id))
  return (
    <div className={`explicacao explicacao-${tamanho}`}>
      {/* A chave faz a troca de cena ou de texto entrar suavemente. */}
      <Trocar key={`${cena.id} ${nivel} ${outroJeito}`} movimento={movimento} letras={texto.length}>
        <h3>{cena.titulo[nivel]}</h3>
        <TextoComTermos texto={texto} glossario={glossario} />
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
        {daCena.length > 0 ? (
          <Fontes fontes={daCena} aoAbrir={aoAbrirFontes} />
        ) : (
          saude && <p className="sem-fonte">Sem artigo de apoio</p>
        )}
      </Trocar>
      <button type="button" className="botao-leve" onClick={aoTrocarJeito}>
        {outroJeito ? 'Ver explicação original' : 'Não entendi'}
      </button>
    </div>
  )
}
