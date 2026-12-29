import { useRef, useState, type ReactNode } from 'react'
import type { Aula, Nivel } from '../../shared/tipos'
import { passoDe, useConstrucao, useMovimentoReduzido, type Movimento } from './construcao'
import { etapasDoDesenho } from './etapasDoDesenho'
import { ramosVisiveis } from './mapaVisivel'
import { useMarcador } from './useMarcador'

/** O tempo da última peça do desenho assentar, e o do destaque caminhar: os mesmos do CSS. */
const ASSENTAR = 450
const CAMINHAR = 450
/** Sem desenho na cena, o destaque sai logo depois do texto. */
const DEPOIS_DO_TEXTO = 800

/** Quando o destaque sai: um de cada vez, então só com a última peça do desenho parada. */
function saidaDoDestaque(etapas: number, movimento: Movimento): number {
  return etapas === 0 ? DEPOIS_DO_TEXTO : (movimento.atraso ?? 0) + etapas * passoDe(etapas, movimento) + ASSENTAR
}

type PropsDoNo = {
  animar: boolean
  /** Um salto: nada deve se mover. */
  direto: boolean
  /** O destaque ainda não chegou: o que é novo espera, tracejado e já legível. */
  espera: boolean
  atraso: number
  classe: string
  atual?: boolean
  alvo?: boolean
  children: ReactNode
}

/** Um nó brota uma vez, quando aparece. Os que já estavam ficam quietos. */
function No({ animar, direto, espera, atraso, classe, atual, alvo, children }: PropsDoNo) {
  const [novo, setNovo] = useState(animar)
  // De vez: se só parasse durante o salto, tudo brotaria de novo na cena seguinte.
  if (novo && direto) setNovo(false)
  const [brotou, setBrotou] = useState(false)
  if (novo && !espera && !brotou) setBrotou(true)
  const brota = novo && (brotou || !espera)
  return (
    <span
      className={`${classe}${alvo ? ' atual' : ''}${brota ? ' brota' : novo ? ' por-vir' : ''}`}
      style={brota ? { animationDelay: `${atraso}ms` } : undefined}
      aria-current={atual ? 'true' : undefined}
      data-alvo={alvo ? '' : undefined}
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
  const itens = ramos.flatMap((r) => r.itens.map((i) => ({ chave: `${r.id}-${i.posicao}`, cenaId: i.cenaId })))
  /** Um item só é o atual, mesmo que a cena tenha vários: os outros ficam marcados de leve. */
  const atual = cenaAtualId === null ? null : (itens.find((i) => i.cenaId === cenaAtualId)?.chave ?? null)

  const etapasAntes = etapasDoDesenho(aula.cenas.find((c) => c.id === cenaAtualId)?.diagrama[nivel])
  const saida = saidaDoDestaque(etapasAntes, movimento)
  // Duas etapas a cada cena: o destaque caminha, e depois o que é novo brota.
  const { etapa, direto } = useConstrucao(`${cenaAtualId} ${nivel}`, 2, {
    ...movimento,
    ...(movimento.atraso === undefined ? {} : { atraso: saida - CAMINHAR, ate: saida + CAMINHAR }),
  })
  const espera = cenaAtualId !== null && etapa < 2
  // Depois do desenho sobra pouco: quem chega por último não passa dos 4 s da cena.
  const noTempo = (ms: number) => Math.min(ms, cenaAtualId === null ? 1600 : 150)
  const [onde, setOnde] = useState({ item: atual, cena: cenaAtualId })
  if (etapa >= 1 && (onde.item !== atual || onde.cena !== cenaAtualId)) setOnde({ item: atual, cena: cenaAtualId })

  const lista = useRef<HTMLUListElement>(null)
  useMarcador(lista, onde.item)

  return (
    <div className={`mapa${movimento.tocando || movimento.pular ? '' : ' parado'}${direto ? ' direto' : ''}`}>
      <p className="mapa-raiz">{aula.mapa.raiz}</p>
      {ramos.length === 0 ? (
        <p className="mapa-vazio">Os ramos aparecem conforme o assunto avança.</p>
      ) : (
        <ul className="mapa-ramos" ref={lista}>
          {ramos.map((ramo, r) => (
            <li key={ramo.id}>
              <No
                animar={animar}
                direto={direto}
                espera={espera}
                atraso={noTempo(r * 150)}
                classe={`mapa-ramo${onde.cena !== null && ramo.itens.some((i) => i.cenaId === onde.cena) ? ' em-foco' : ''}`}
              >
                {ramo.nome}
              </No>
              <ul>
                {ramo.itens.map((item, i) => {
                  const chave = `${ramo.id}-${item.posicao}`
                  return (
                    <li key={item.posicao}>
                      <No
                        animar={animar}
                        direto={direto}
                        espera={espera}
                        atraso={noTempo(r * 150 + (i + 1) * 90)}
                        classe={`mapa-item${onde.cena !== null && item.cenaId === onde.cena ? ' da-cena' : ''}`}
                        atual={chave === atual}
                        alvo={chave === onde.item}
                      >
                        {item.nome[nivel]}
                      </No>
                    </li>
                  )
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
