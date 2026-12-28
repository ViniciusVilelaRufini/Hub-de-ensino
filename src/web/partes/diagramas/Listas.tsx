// Diagramas em sequência: passos, conta, linha do tempo e ciclo.
import type { Diagrama } from '../../../shared/tipos'
import { Parte, type Desenho } from './Quadro'

type De<T extends Diagrama['tipo']> = Extract<Diagrama, { tipo: T }>

export function passos({ itens }: De<'passos'>): Desenho {
  return {
    titulo: 'Passo a passo',
    descricao: `Passos em sequência: ${itens.join('; ')}.`,
    etapas: itens.length,
    corpo: (
      <ol className="passos">
        {itens.map((item, i) => (
          <Parte key={i} i={i} as="li">
            <span className="numero" aria-hidden="true">{i + 1}</span>
            <span>{item}</span>
          </Parte>
        ))}
      </ol>
    ),
  }
}

export function conta({ linhas, resultado }: De<'conta'>): Desenho {
  return {
    titulo: 'Conta passo a passo',
    descricao: `Conta em ${linhas.length} linhas: ${linhas.join('; ')}. Resultado: ${resultado}.`,
    etapas: linhas.length + 1,
    corpo: (
      <div className="conta">
        {linhas.map((linha, i) => (
          <Parte key={i} i={i} as="p">
            {linha}
          </Parte>
        ))}
        <Parte i={linhas.length} as="p" className="conta-resultado">
          {resultado}
        </Parte>
      </div>
    ),
  }
}

export function linhaDoTempo({ eventos }: De<'linha-do-tempo'>): Desenho {
  return {
    titulo: 'Linha do tempo',
    descricao: `Acontecimentos em ordem: ${eventos.map((e) => `${e.quando}, ${e.oque}`).join('; ')}.`,
    etapas: eventos.length,
    corpo: (
      <ol className="linha-do-tempo">
        {eventos.map((evento, i) => (
          <Parte key={i} i={i} as="li">
            <strong>{evento.quando}</strong>
            <span>{evento.oque}</span>
          </Parte>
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
    corpo: (
      <div className="ciclo">
        <ol>
          {etapas.map((etapa, i) => (
            <Parte key={i} i={i} as="li">
              <strong>{etapa.nome}</strong>
              <span>{etapa.descricao}</span>
            </Parte>
          ))}
        </ol>
        <Parte i={etapas.length} as="p" className="ciclo-volta">
          <span aria-hidden="true">↺ </span>e volta para o começo
        </Parte>
      </div>
    ),
  }
}
