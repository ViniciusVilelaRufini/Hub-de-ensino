// Um trecho de texto com partes destacadas e comentadas.
import type { Diagrama } from '../../../shared/tipos'
import { segmentar } from './calculos'
import { Parte, type Desenho } from './Quadro'

export function trecho({ texto, notas }: Extract<Diagrama, { tipo: 'trecho' }>): Desenho {
  return {
    titulo: 'Trecho comentado',
    descricao: `Texto “${texto}” com ${notas.length} comentário(s).`,
    etapas: 1 + notas.length,
    corpo: (
      <div className="trecho">
        <Parte i={0} as="blockquote">
          {segmentar(texto, notas.map((n) => n.parte)).map((pedaco, i) =>
            pedaco.nota === null ? (
              pedaco.texto
            ) : (
              <mark key={i}>
                {pedaco.texto}
                <sup aria-hidden="true">{pedaco.nota + 1}</sup>
              </mark>
            ),
          )}
        </Parte>
        <ol>
          {notas.map((nota, i) => (
            <Parte key={i} i={i + 1} as="li">
              <span className="numero" aria-hidden="true">{i + 1}</span>
              <span>
                <strong>{nota.parte}</strong>: {nota.comentario}
              </span>
            </Parte>
          ))}
        </ol>
      </div>
    ),
  }
}
