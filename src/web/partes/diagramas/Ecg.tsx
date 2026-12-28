// Traçado do coração correndo como num monitor. Só se mexe enquanto o vídeo toca.
import type { Diagrama } from '../../../shared/tipos'
import { caminho, ecgPontos, type Ritmo } from './calculos'
import { Parte, useTocando, type Desenho } from './Quadro'

const NOMES: Record<Ritmo, string> = {
  normal: 'ritmo normal, regular',
  'fibrilacao-ventricular': 'fibrilação ventricular, ondas irregulares',
  'taquicardia-ventricular': 'taquicardia ventricular, complexos largos e rápidos',
  assistolia: 'assistolia, linha quase reta',
}

function Monitor({ ritmo }: { ritmo: Ritmo }) {
  const tocando = useTocando()
  return (
    <svg className={`monitor${tocando ? '' : ' ecg-parado'}`} viewBox="0 0 360 72" preserveAspectRatio="none" aria-hidden="true">
      <path className="grade" d="M0 18H360M0 36H360M0 54H360M60 0V72M120 0V72M180 0V72M240 0V72M300 0V72" />
      <g className="ecg-correr">
        <path className={ritmo === 'normal' ? 'onda' : 'onda onda-alerta'} d={caminho(ecgPontos(ritmo))} />
      </g>
    </svg>
  )
}

export function ecg({ tracados }: Extract<Diagrama, { tipo: 'ecg' }>): Desenho {
  return {
    titulo: 'Traçado do coração',
    descricao: `Traçado de ${tracados.map((t) => `${t.legenda} (${NOMES[t.ritmo]})`).join('; ')}. Desenho ilustrativo.`,
    etapas: tracados.length,
    corpo: (
      <div className="ecg">
        {tracados.map((tracado, i) => (
          <Parte key={i} i={i}>
            <p className={tracado.ritmo === 'normal' ? '' : 'alerta'}>{tracado.legenda}</p>
            <Monitor ritmo={tracado.ritmo} />
          </Parte>
        ))}
      </div>
    ),
  }
}
