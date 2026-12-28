// A área que o sistema identificou no conteúdo. É informação: a pessoa não escolhe.
import { NOMES_AREAS, type Area } from '../../shared/tipos'

export function Assunto({ area }: { area: Area }) {
  return <p className="assunto-identificado">{`Assunto identificado: ${NOMES_AREAS[area]}`}</p>
}
