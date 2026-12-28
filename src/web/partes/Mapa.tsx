import { useState, type ReactNode } from 'react'
import type { Aula, Nivel } from '../../shared/tipos'
import { useMovimentoReduzido, type Movimento } from './construcao'
import { ramosVisiveis } from './mapaVisivel'

/** Um nó brota uma vez, quando aparece. Os que já estavam ficam quietos. */
function No({ animar, atraso, classe, atual, children }: { animar: boolean; atraso: number; classe: string; atual?: boolean; children: ReactNode }) {
  const [brota] = useState(animar)
  return (
    <span
      className={`${classe}${atual ? ' atual' : ''}${brota ? ' brota' : ''}`}
      style={brota ? { animationDelay: `${Math.min(atraso, 1600)}ms` } : undefined}
      aria-current={atual ? 'true' : undefined}
    >
      {children}
    </span>
  )
}

export function Mapa({
  aula,
  nivel,
  cenaAtualId,
  ate,
  movimento,
}: {
  aula: Aula
  nivel: Nivel
  cenaAtualId: string | null
  /** Tempo do vídeo; nulo = mapa completo. */
  ate: number | null
  movimento: Movimento
}) {
  const reduzido = useMovimentoReduzido()
  const animar = !movimento.pular && !reduzido
  const ramos = ramosVisiveis(aula, nivel, ate)

  return (
    <div className={`mapa${movimento.tocando || movimento.pular ? '' : ' parado'}`}>
      <p className="mapa-raiz">{aula.mapa.raiz}</p>
      {ramos.length === 0 ? (
        <p className="mapa-vazio">Os ramos aparecem conforme o assunto avança.</p>
      ) : (
        <ul className="mapa-ramos">
          {ramos.map((ramo, r) => (
            <li key={ramo.id}>
              <No animar={animar} atraso={r * 150} classe={`mapa-ramo${ramo.itens.some((i) => i.cenaId === cenaAtualId) ? ' em-foco' : ''}`}>
                {ramo.nome}
              </No>
              <ul>
                {ramo.itens.map((item, i) => (
                  <li key={item.posicao}>
                    <No animar={animar} atraso={r * 150 + (i + 1) * 90} classe="mapa-item" atual={item.cenaId === cenaAtualId}>
                      {item.nome[nivel]}
                    </No>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
