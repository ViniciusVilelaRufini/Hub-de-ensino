// O que a própria aula responde, sem custo: a explicação da cena, o termo, o desenho e o ponto do vídeo.
import { radicais } from '../../shared/radicais'
import type { Aula, Cena, Nivel } from '../../shared/tipos'
import type { Achado } from '../buscaNasAulas'
import { DiagramaView } from './diagramas/DiagramaView'
import { Mapa } from './Mapa'
import { emMinutos } from './tempo'

type Props = {
  achados: Achado[]
  aula: Aula
  pergunta: string
  nivel: Nivel
  /** Ausente quando o vídeo não tem tempos. */
  irPara?(segundos: number): void
  aoPerguntar(): void
}

export function RespostaDaAula({ achados, aula, pergunta, nivel, irPara, aoPerguntar }: Props) {
  const cenas = achados.flatMap((a) => aula.cenas.find((c) => c.id === a.cenaId) ?? [])
  // Só responde a cena que explica alguma coisa; as outras são apenas relacionadas.
  const resposta = cenas.find((c) => c.explicacao[nivel].trim())
  const outras = cenas.filter((c) => c !== resposta)
  const dito = ` ${radicais(pergunta)} `
  const termos = aula.glossario.filter((g) => dito.includes(` ${radicais(g.termo)} `))
  const verNoVideo = (cena: Cena) =>
    irPara &&
    cena.inicio !== null && (
      <button type="button" className="botao-leve" onClick={() => irPara(cena.inicio!)}>
        {`Ver no vídeo (${emMinutos(cena.inicio)})`}
      </button>
    )

  return (
    <div className="nesta-aula">
      {resposta && (
        <>
          <p>Nesta aula, sem custo:</p>
          <h3>{resposta.titulo[nivel]}</h3>
          <p>{resposta.explicacao[nivel]}</p>
          {termos.map((g) => (
            <p key={g.termo} className="termo-achado">
              <strong>{g.termo}</strong>: {g.significado}
            </p>
          ))}
          <DiagramaView key={resposta.id} diagrama={resposta.diagrama[nivel]} movimento={{ tocando: true, pular: false }} />
          {verNoVideo(resposta)}
        </>
      )}
      {outras.length > 0 && (
        <>
          <p>{resposta ? 'Também nesta aula:' : 'Cena relacionada:'}</p>
          <ul>
            {outras.map((c) => (
              <li key={c.id}>
                <strong>{c.titulo[nivel]}</strong>
                {verNoVideo(c)}
              </li>
            ))}
          </ul>
        </>
      )}
      <button type="button" className="botao-leve" onClick={aoPerguntar}>
        {resposta ? 'Perguntar à IA mesmo assim' : 'Perguntar à IA'}
      </button>
    </div>
  )
}

type Local = { nivel: Nivel; irPara?(segundos: number): void; aoPerguntar(): void }

const IrPara = ({ inicio, irPara }: { inicio: number | null; irPara?(segundos: number): void }) =>
  irPara && inicio !== null ? (
    <button type="button" className="botao-leve" onClick={() => irPara(inicio)}>
      {`Ver no vídeo (${emMinutos(inicio)})`}
    </button>
  ) : null

/** "Resume o vídeo": o resumo, as cenas com o tempo e o mapa que a aula já tem. */
export function ResumoDoVideo({ aula, nivel, irPara, aoPerguntar }: Local & { aula: Aula }) {
  return (
    <div className="nesta-aula resumo-do-video">
      <p>Nesta aula, sem custo:</p>
      <h3>Resumo do vídeo</h3>
      <p>{aula.resumo[nivel]}</p>
      <ol>
        {aula.cenas
          .filter((c) => nivel === 'estudante' || !c.soEstudante)
          .map((c) => (
            <li key={c.id}>
              <strong>{c.titulo[nivel]}</strong> <IrPara inicio={c.inicio} irPara={irPara} />
            </li>
          ))}
      </ol>
      <Mapa aula={aula} nivel={nivel} cenaAtualId={null} ate={null} movimento={{ tocando: true, pular: false }} />
      <button type="button" className="botao-leve" onClick={aoPerguntar}>
        Perguntar à IA mesmo assim
      </button>
    </div>
  )
}

/** "Não entendi essa parte": a cena atual explicada de outro jeito. */
export function OutroJeitoDaCena({ cena, nivel, irPara, aoPerguntar }: Local & { cena: Cena }) {
  return (
    <div className="nesta-aula">
      <p>De outro jeito, sem custo:</p>
      <h3>{cena.titulo[nivel]}</h3>
      <p>{cena.outroJeito[nivel]}</p>
      <IrPara inicio={cena.inicio} irPara={irPara} />
      <button type="button" className="botao-leve" onClick={aoPerguntar}>
        Perguntar à IA mesmo assim
      </button>
    </div>
  )
}
