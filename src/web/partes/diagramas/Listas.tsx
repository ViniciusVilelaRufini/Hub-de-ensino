// Diagramas em sequência: passos, conta, linha do tempo e ciclo.
import type { Diagrama } from '../../../shared/tipos'
import { mudancas } from './calculos'
import { Parte, Peca, useQuadro, type Desenho } from './Quadro'

type De<T extends Diagrama['tipo']> = Extract<Diagrama, { tipo: T }>

/** Numa sequência, a peça se liga à de antes e à de depois; no ciclo, a última se liga à primeira. */
function emSequencia(nomes: string[], dica: string, { volta = false, datas = false } = {}): Desenho['pecas'] {
  const total = nomes.length
  return {
    dica,
    ver: (id) => {
      const i = Number(id)
      const [antes, depois] = [i - 1, i + 1].map((k) => (volta && total > 1 ? (k + total) % total : k))
      const nota = [
        nomes[antes!] !== undefined ? `Vem depois de “${nomes[antes!]}”` : 'É o começo',
        // Uma data vem antes da outra; não quer dizer que cause a outra.
        nomes[depois!] === undefined ? 'é o fim' : `${!datas ? 'leva a' : i > 0 ? 'antes de' : 'vem antes de'} “${nomes[depois!]}”`,
      ]
      return { ligadas: [String(antes), String(depois)], nota: nota.join(' e ') }
    },
  }
}

export function passos({ itens }: De<'passos'>): Desenho {
  return {
    titulo: 'Passo a passo',
    descricao: `Passos em sequência: ${itens.join('; ')}.`,
    etapas: itens.length,
    pecas: emSequencia(itens, 'Toque em um passo.'),
    corpo: (
      <ol className="passos">
        {itens.map((item, i) => (
          <Peca key={i} i={i} id={String(i)}>
            <span className="numero" aria-hidden="true">{i + 1}</span>
            <span>{item}</span>
          </Peca>
        ))}
      </ol>
    ),
  }
}

/** Na linha escolhida, o que mudou da anterior fica grifado. */
function Linha({ id, texto, anterior }: { id: string; texto: string; anterior?: string }) {
  const { escolhida } = useQuadro()
  if (escolhida !== id || anterior === undefined) return texto
  return mudancas(anterior, texto).map((pedaco, i) =>
    pedaco.novo ? (
      <span key={i} className="mudou">
        {pedaco.texto}
      </span>
    ) : (
      pedaco.texto
    ),
  )
}

export function conta({ linhas, resultado }: De<'conta'>): Desenho {
  return {
    titulo: 'Conta passo a passo',
    descricao: `Conta em ${linhas.length} linhas: ${linhas.join('; ')}. Resultado: ${resultado}.`,
    etapas: linhas.length + 1,
    pecas: {
      dica: 'Toque em uma linha para ver o que mudou.',
      ver: (id) => {
        const i = Number(id)
        const todas = [...linhas, resultado]
        const grifou = i > 0 && mudancas(todas[i - 1]!, todas[i]!).some((p) => p.novo)
        return { ligadas: [String(i - 1)], nota: i === 0 ? 'É daqui que a conta parte' : grifou ? 'O grifo mostra o que mudou da linha de cima' : 'Continua a linha de cima' }
      },
    },
    corpo: (
      <div className="conta">
        {linhas.map((linha, i) => (
          <Peca key={i} i={i} id={String(i)} as="p">
            <Linha id={String(i)} texto={linha} anterior={linhas[i - 1]} />
          </Peca>
        ))}
        <Peca i={linhas.length} id={String(linhas.length)} as="p" className="conta-resultado">
          <Linha id={String(linhas.length)} texto={resultado} anterior={linhas.at(-1)} />
        </Peca>
      </div>
    ),
  }
}

export function linhaDoTempo({ eventos }: De<'linha-do-tempo'>): Desenho {
  return {
    titulo: 'Linha do tempo',
    descricao: `Acontecimentos em ordem: ${eventos.map((e) => `${e.quando}, ${e.oque}`).join('; ')}.`,
    etapas: eventos.length,
    pecas: emSequencia(eventos.map((e) => e.quando), 'Toque em um acontecimento.', { datas: true }),
    corpo: (
      <ol className="linha-do-tempo">
        {eventos.map((evento, i) => (
          <Peca key={i} i={i} id={String(i)}>
            <strong>{evento.quando}</strong>
            <span>{evento.oque}</span>
          </Peca>
        ))}
      </ol>
    ),
  }
}

export function ciclo({ etapas }: De<'ciclo'>): Desenho {
  return {
    titulo: 'Ciclo',
    descricao: `Ciclo de ${etapas.length} etapas, que volta ao começo: ${etapas.map((e) => e.nome).join(', ')}.`,
    etapas: etapas.length + 1,
    pecas: emSequencia(etapas.map((e) => e.nome), 'Toque em uma etapa.', { volta: true }),
    corpo: (
      <div className="ciclo">
        <ol>
          {etapas.map((etapa, i) => (
            <Peca key={i} i={i} id={String(i)}>
              <strong>{etapa.nome}</strong>
              <span>{etapa.descricao}</span>
            </Peca>
          ))}
        </ol>
        <Parte i={etapas.length} as="p" className="ciclo-volta">
          <span aria-hidden="true">↺ </span>e volta para o começo
        </Parte>
      </div>
    ),
  }
}
