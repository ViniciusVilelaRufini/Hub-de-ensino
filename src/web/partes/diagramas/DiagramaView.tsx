import type { Diagrama } from '../../../shared/tipos'
import type { Movimento } from '../construcao'
import { ecg } from './Ecg'
import { funcao } from './Funcao'
import { causas, classificacao, comparacao, partes } from './Grupos'
import { ciclo, conta, linhaDoTempo, passos } from './Listas'
import { Quadro, type Desenho } from './Quadro'
import { trecho } from './Trecho'

function desenhar(d: Diagrama): Desenho {
  switch (d.tipo) {
    case 'passos':
      return passos(d)
    case 'comparacao':
      return comparacao(d)
    case 'ecg':
      return ecg(d)
    case 'funcao':
      return funcao(d)
    case 'conta':
      return conta(d)
    case 'partes':
      return partes(d)
    case 'linha-do-tempo':
      return linhaDoTempo(d)
    case 'ciclo':
      return ciclo(d)
    case 'causas':
      return causas(d)
    case 'classificacao':
      return classificacao(d)
    case 'trecho':
      return trecho(d)
  }
}

/** `aoExplorar` avisa que a pessoa começou a mexer no desenho: durante a aula, isso fixa a cena. */
export function DiagramaView({ diagrama, movimento, aoExplorar }: { diagrama: Diagrama | null; movimento: Movimento; aoExplorar?: () => void }) {
  if (!diagrama) return null
  return <Quadro {...desenhar(diagrama)} chave={JSON.stringify(diagrama)} movimento={movimento} aoExplorar={aoExplorar} />
}
