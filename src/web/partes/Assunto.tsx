// A área que o sistema identificou no conteúdo. É informação: a pessoa não escolhe.
import { NOMES_AREAS, type Area } from '../../shared/tipos'
import { SimboloDaArea } from './SimboloDaArea'

export function Assunto({ area }: { area: Area }) {
  return (
    <p className="assunto-identificado">
      <SimboloDaArea area={area} />
      {`Assunto identificado: ${NOMES_AREAS[area]}`}
    </p>
  )
}
