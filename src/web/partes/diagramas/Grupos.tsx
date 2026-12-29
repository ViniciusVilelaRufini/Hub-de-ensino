// Diagramas de agrupamento: comparação, partes de um todo, causas e classificação.
import type { Diagrama } from '../../../shared/tipos'
import { Parte, Peca, type Desenho } from './Quadro'

type De<T extends Diagrama['tipo']> = Extract<Diagrama, { tipo: T }>

export function comparacao({ esquerda, direita }: De<'comparacao'>): Desenho {
  const lados = [esquerda, direita]
  return {
    titulo: 'Comparação',
    descricao: `Comparação entre ${lados.map((l) => `${l.titulo} (${l.pontos.join('; ')})`).join(' e ')}.`,
    etapas: 1 + Math.max(esquerda.pontos.length, direita.pontos.length),
    pecas: {
      dica: 'Toque em um ponto para destacar.',
      ver: (id) => ({ ligadas: [], nota: `De “${lados[Number(id[0])]!.titulo}”` }),
    },
    corpo: (
      <div className="comparacao">
        {lados.map((lado, i) => (
          <div key={i} className={i === 0 ? 'lado' : 'lado lado-outro'}>
            <Parte i={0} as="h4">
              {lado.titulo}
            </Parte>
            <ul>
              {lado.pontos.map((ponto, j) => (
                <Peca key={j} i={j + 1} id={`${i}-${j}`}>
                  {ponto}
                </Peca>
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
    pecas: {
      dica: 'Toque em uma parte.',
      ver: (id) => ({ ligadas: [], nota: `“${partes[Number(id)]!.nome}” faz parte de “${todo}”` }),
    },
    corpo: (
      <div className="arvore">
        <Parte i={0} as="p" className="no-escuro">
          {todo}
        </Parte>
        <ul>
          {partes.map((parte, i) => (
            <Peca key={i} i={i + 1} id={String(i)}>
              <strong>{parte.nome}</strong>
              <span>{parte.descricao}</span>
            </Peca>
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
    pecas: {
      dica: 'Toque em um grupo.',
      ver: (id) => {
        const { nome, exemplos } = grupos[Number(id)]!
        return { ligadas: [], nota: `“${nome}”: ${exemplos.length} ${exemplos.length === 1 ? 'exemplo' : 'exemplos'} de “${raiz}”` }
      },
    },
    corpo: (
      <div className="arvore">
        <Parte i={0} as="p" className="no-escuro">
          {raiz}
        </Parte>
        <ul>
          {grupos.map((grupo, i) => (
            <Peca key={i} i={i + 1} id={String(i)}>
              <strong>{grupo.nome}</strong>
              <span className="fichas">
                {grupo.exemplos.map((exemplo, j) => (
                  <span key={j}>{exemplo}</span>
                ))}
              </span>
            </Peca>
          ))}
        </ul>
      </div>
    ),
  }
}

export function causas({ causas, fato, consequencias }: De<'causas'>): Desenho {
  const antes = causas.map((_, i) => `causa-${i}`)
  const depois = consequencias.map((_, i) => `efeito-${i}`)
  const coluna = (titulo: string, itens: string[], ids: string[], de: number, classe: string) => (
    <div className={classe}>
      <h4>{titulo}</h4>
      <ul>
        {itens.map((item, i) => (
          <Peca key={i} i={de + i} id={ids[i]!}>
            {item}
          </Peca>
        ))}
      </ul>
    </div>
  )
  return {
    titulo: 'Causas e consequências',
    descricao: `Causas (${causas.join('; ')}) levam a: ${fato}. Consequências: ${consequencias.join('; ')}.`,
    etapas: causas.length + 1 + consequencias.length,
    pecas: {
      dica: 'Toque em uma causa, no fato ou em uma consequência.',
      ver: (id) =>
        id === 'fato'
          ? { ligadas: [...antes, ...depois], nota: `“${fato}”: as causas antes, as consequências depois` }
          : { ligadas: ['fato'], nota: antes.includes(id) ? `É uma causa de “${fato}”` : `É uma consequência de “${fato}”` },
    },
    corpo: (
      <div className="causas">
        {coluna('Causas', causas, antes, 0, 'causas-antes')}
        <Peca i={causas.length} id="fato" as="p" className="no-escuro">
          {fato}
        </Peca>
        {coluna('Consequências', consequencias, depois, causas.length + 1, 'causas-depois')}
      </div>
    ),
  }
}
