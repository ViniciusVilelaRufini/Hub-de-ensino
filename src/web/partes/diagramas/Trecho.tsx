// Um trecho de texto com partes destacadas e comentadas.
import type { Diagrama } from '../../../shared/tipos'
import { segmentar } from './calculos'
import { Parte, Peca, useQuadro, type Desenho } from './Quadro'

/** O pedaço no texto também responde. No teclado, quem responde é a nota: não há duas paradas para a mesma coisa. */
function Pedaco({ nota, texto }: { nota: number; texto: string }) {
  const { escolhida, escolher } = useQuadro()
  return (
    <mark className={escolhida === String(nota) ? 'aceso' : undefined} onClick={() => escolher(String(nota))}>
      {texto}
      <sup aria-hidden="true">{nota + 1}</sup>
    </mark>
  )
}

export function trecho({ texto, notas }: Extract<Diagrama, { tipo: 'trecho' }>): Desenho {
  return {
    titulo: 'Trecho comentado',
    descricao: `Texto “${texto}” com ${notas.length} comentário(s).`,
    etapas: 1 + notas.length,
    pecas: {
      dica: 'Toque em uma nota ou no texto grifado.',
      ver: (id) => ({ ligadas: [], nota: `Nota ${Number(id) + 1} de ${notas.length}: “${notas[Number(id)]!.parte}”` }),
    },
    corpo: (
      <div className="trecho">
        <Parte i={0} as="blockquote">
          {segmentar(texto, notas.map((n) => n.parte)).map((pedaco, i) =>
            pedaco.nota === null ? (
              pedaco.texto
            ) : (
              <Pedaco key={i} nota={pedaco.nota} texto={pedaco.texto} />
            ),
          )}
        </Parte>
        <ol>
          {notas.map((nota, i) => (
            <Peca key={i} i={i + 1} id={String(i)}>
              <span className="numero" aria-hidden="true">{i + 1}</span>
              <span>
                <strong>{nota.parte}</strong>: {nota.comentario}
              </span>
            </Peca>
          ))}
        </ol>
      </div>
    ),
  }
}
