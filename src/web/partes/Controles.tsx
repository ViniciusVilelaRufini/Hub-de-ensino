// A barra do design: tocar/pausar, tempo, marcadores de cena e a linha de estado.
import type { CSSProperties, ReactNode } from 'react'
import type { Cena, Nivel } from '../../shared/tipos'
import { emMinutos } from './tempo'

/** Distância mínima, em % da barra, entre dois marcadores da mesma fileira. */
const FOLGA = 9

/** Cenas próximas descem de fileira: um marcador em cima do outro não dá para clicar. */
export function fileiras(posicoes: number[]): number[] {
  const ultima: number[] = []
  return posicoes.map((p) => {
    let f = 0
    while (ultima[f] !== undefined && p - ultima[f]! < FOLGA) f += 1
    ultima[f] = p
    return f
  })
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
  const fileira = fileiras(posicao)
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
          <div className="marcadores" style={{ height: 30 * (1 + Math.max(0, ...fileira)) }}>
            {comTempo.map((c, i) => (
              <button
                key={c.id}
                type="button"
                className={i < indice ? 'vista' : i === indice ? 'agora' : ''}
                style={{ left: `${posicao[i]}%`, top: 30 * fileira[i]! }}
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
