// Uma resposta que a pessoa já pagou: de onde é, quando, e o texto inteiro a um clique.
import { NOMES_AREAS, type Nivel, type RespostaSalva } from '../../shared/tipos'
import { Resposta } from './Resposta'

export function RespostaGuardada({ salva, nivel }: { salva: RespostaSalva; nivel: Nivel }) {
  const { resposta, pergunta, guardadaEm } = salva
  return (
    <li>
      <h3>{resposta.titulo}</h3>
      <p className="de-onde">{`${NOMES_AREAS[resposta.materia]} · respondida em ${new Date(guardadaEm).toLocaleDateString('pt-BR')}`}</p>
      <p>Você perguntou: {pergunta}</p>
      <details>
        <summary>Ver a resposta guardada</summary>
        <Resposta resposta={{ ...resposta, reaproveitada: true }} nivel={nivel} semTitulo />
      </details>
    </li>
  )
}
