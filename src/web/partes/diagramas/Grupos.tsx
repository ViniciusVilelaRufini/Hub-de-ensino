// Diagramas de agrupamento: comparação, partes de um todo, causas e classificação.
import type { Diagrama } from '../../../shared/tipos'
import { Parte, type Desenho } from './Quadro'

type De<T extends Diagrama['tipo']> = Extract<Diagrama, { tipo: T }>

export function comparacao({ esquerda, direita }: De<'comparacao'>): Desenho {
  const lados = [esquerda, direita]
  return {
    titulo: 'Comparação',
    descricao: `Comparação entre ${lados.map((l) => `${l.titulo} (${l.pontos.join('; ')})`).join(' e ')}.`,
    etapas: 1 + Math.max(esquerda.pontos.length, direita.pontos.length),
    corpo: (
      <div className="comparacao">
        {lados.map((lado, i) => (
          <div key={i} className={i === 0 ? 'lado' : 'lado lado-outro'}>
            <Parte i={0} as="h4">
              {lado.titulo}
            </Parte>
            <ul>
              {lado.pontos.map((ponto, j) => (
                <Parte key={j} i={j + 1} as="li">
                  {ponto}
                </Parte>
              ))}
            </ul>
          </div>
        ))}
      </div>
    ),
  }
}

export function partes({ todo, partes }: De<'partes'>): Desenho {
  return {
    titulo: 'Partes de um todo',
    descricao: `${todo} se divide em: ${partes.map((p) => p.nome).join(', ')}.`,
    etapas: 1 + partes.length,
    corpo: (
      <div className="arvore">
        <Parte i={0} as="p" className="no-escuro">
          {todo}
        </Parte>
        <ul>
          {partes.map((parte, i) => (
            <Parte key={i} i={i + 1} as="li">
              <strong>{parte.nome}</strong>
              <span>{parte.descricao}</span>
            </Parte>
          ))}
        </ul>
      </div>
    ),
  }
}

export function classificacao({ raiz, grupos }: De<'classificacao'>): Desenho {
  return {
    titulo: 'Classificação',
    descricao: `${raiz}, em grupos: ${grupos.map((g) => `${g.nome} (${g.exemplos.join(', ')})`).join('; ')}.`,
    etapas: 1 + grupos.length,
    corpo: (
      <div className="arvore">
        <Parte i={0} as="p" className="no-escuro">
          {raiz}
        </Parte>
        <ul>
          {grupos.map((grupo, i) => (
            <Parte key={i} i={i + 1} as="li">
              <strong>{grupo.nome}</strong>
              <span className="fichas">
                {grupo.exemplos.map((exemplo, j) => (
                  <span key={j}>{exemplo}</span>
                ))}
              </span>
            </Parte>
          ))}
        </ul>
      </div>
    ),
  }
}

export function causas({ causas, fato, consequencias }: De<'causas'>): Desenho {
  const coluna = (titulo: string, itens: string[], de: number, classe: string) => (
    <div className={classe}>
      <h4>{titulo}</h4>
      <ul>
        {itens.map((item, i) => (
          <Parte key={i} i={de + i} as="li">
            {item}
          </Parte>
        ))}
      </ul>
    </div>
  )
  return {
    titulo: 'Causas e consequências',
    descricao: `Causas (${causas.join('; ')}) levam a: ${fato}. Consequências: ${consequencias.join('; ')}.`,
    etapas: causas.length + 1 + consequencias.length,
    corpo: (
      <div className="causas">
        {coluna('Causas', causas, 0, 'causas-antes')}
        <Parte i={causas.length} as="p" className="no-escuro">
          {fato}
        </Parte>
        {coluna('Consequências', consequencias, causas.length + 1, 'causas-depois')}
      </div>
    ),
  }
}
