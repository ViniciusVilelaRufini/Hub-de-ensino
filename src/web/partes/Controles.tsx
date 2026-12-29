// A barra do design: tocar/pausar, tempo, marcadores de cena e a linha de estado.
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Cena, Nivel } from '../../shared/tipos'
import { emMinutos } from './tempo'

/** Distância mínima, em pixels, entre os centros de dois marcadores: um em cima do outro não dá para clicar. */
export const FOLGA = 28

/**
 * Todos em uma linha, na ordem, o mais perto possível do tempo de cada cena (`posicoes`, em % da barra).
 * Nulo quando a barra é estreita demais para todos.
 */
export function emLinha(posicoes: number[], largura: number): number[] | null {
  const sobra = largura - FOLGA * (posicoes.length - 1)
  if (sobra < 0) return null
  // Sem a folga de cada um, basta que não voltem: grupos que se cruzam ficam na média.
  const grupos: { soma: number; n: number }[] = []
  posicoes.forEach((p, i) => {
    let grupo = { soma: (p / 100) * largura - i * FOLGA, n: 1 }
    for (let antes = grupos.at(-1); antes && antes.soma / antes.n > grupo.soma / grupo.n; antes = grupos.at(-1)) {
      grupo = { soma: grupo.soma + antes.soma, n: grupo.n + antes.n }
      grupos.pop()
    }
    grupos.push(grupo)
  })
  return grupos.flatMap(({ soma, n }) => Array<number>(n).fill(Math.min(sobra, Math.max(0, soma / n)))).map((x, i) => x + i * FOLGA)
}

export function Controles({
  tocando,
  t,
  duracao,
  cenas,
  nivel,
  indice,
  aoTocar,
  aoIr,
  children,
}: {
  tocando: boolean
  t: number
  duracao: number
  cenas: Cena[]
  nivel: Nivel
  /** Posição da cena do momento entre as do nível; -1 antes da primeira. */
  indice: number
  aoTocar: () => void
  aoIr: (t: number) => void
  children: ReactNode
}) {
  const comTempo = cenas.filter((c) => c.inicio !== null)
  const posicao = comTempo.map((c) => (c.inicio! / duracao) * 100)
  const faixa = useRef<HTMLDivElement>(null)
  const [largura, setLargura] = useState(0)
  useLayoutEffect(() => {
    const medir = () => setLargura(faixa.current?.clientWidth ?? 0)
    medir()
    if (typeof ResizeObserver === 'undefined') return
    const observador = new ResizeObserver(medir)
    observador.observe(faixa.current!)
    return () => observador.disconnect()
  }, [])
  const lugares = emLinha(posicao, largura)
  /** Onde está a bolinha da barra: ali o risco da cena ficaria por cima dela. */
  const bolinha = (t / duracao) * largura
  return (
    <div className="controles">
      <div className="linha-controles">
        <button type="button" className="tocar" aria-label={tocando ? 'Pausar' : 'Tocar'} onClick={aoTocar}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d={tocando ? 'M3 2h4v12H3zM9 2h4v12H9z' : 'M4 2.5v11l9-5.5z'} />
          </svg>
        </button>
        <div className="barra-de-tempo">
          <input
            type="range"
            min={0}
            max={duracao}
            step={1}
            value={Math.floor(t)}
            aria-label="Tempo do vídeo"
            aria-valuetext={`${emMinutos(t)} de ${emMinutos(duracao)}`}
            onChange={(e) => aoIr(Number(e.target.value))}
            style={{ '--progresso': `${Math.min(100, (t / duracao) * 100)}%` } as CSSProperties}
          />
          <div ref={faixa} className={lugares ? 'marcadores' : 'marcadores em-lista'}>
            {/* O ponto exato de cada cena, na própria barra. */}
            {posicao.map((p, i) => Math.abs((p / 100) * largura - bolinha) > 9 && <i key={comTempo[i]!.id} aria-hidden="true" style={{ left: `${p}%` }} />)}
            {comTempo.map((c, i) => (
              <button
                key={c.id}
                type="button"
                className={i < indice ? 'vista' : i === indice ? 'agora' : ''}
                style={lugares ? { left: lugares[i] } : undefined}
                aria-label={`Ir para ${emMinutos(c.inicio!)}, ${c.titulo[nivel]}`}
                onClick={() => aoIr(c.inicio!)}
              >
                <span>{i + 1}</span>
              </button>
            ))}
          </div>
        </div>
        <span className="tempo">
          {emMinutos(t)} / {emMinutos(duracao)}
        </span>
      </div>
      <div className="linha-estado">{children}</div>
    </div>
  )
}
