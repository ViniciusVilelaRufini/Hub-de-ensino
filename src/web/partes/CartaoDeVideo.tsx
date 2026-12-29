// Um vídeo estudado: completo na Biblioteca (com a remoção em dois cliques), simples no Início.
import { useState } from 'react'
import { videoPronto } from '../../shared/aulaPronta'
import { NOMES_AREAS } from '../../shared/tipos'
import type { Guardado } from '../guardados'
import { SimboloDaArea } from './SimboloDaArea'
import { emMinutos } from './tempo'

export const capa = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`

/** Capa, título e quanto já foi visto: o cartão todo é um link. */
export function CartaoSimples({ id, titulo, nome, endereco, visto }: { id: string; titulo: string; nome: string; endereco: string; visto?: number }) {
  return (
    <li>
      <a className="cartao-simples" href={endereco} aria-label={nome}>
        <div className="capa-simples">
          <img data-voo={id} src={capa(id)} alt="" />
        </div>
        <h3>{titulo}</h3>
        {visto !== undefined && (
          <div className="progresso">
            <span style={{ width: `${Math.min(1, visto) * 100}%` }} />
          </div>
        )}
      </a>
    </li>
  )
}

export function VideoParaContinuar({ registro: { legenda, terminou, parouEm } }: { registro: Guardado }) {
  const { videoId, titulo, duracao } = legenda
  const de = duracao ? ` de ${emMinutos(duracao)}` : ''
  return (
    <CartaoSimples
      id={videoId}
      titulo={titulo}
      nome={terminou ? `Revisar ${titulo}, assistido até o fim` : `Retomar ${titulo}, parou em ${emMinutos(parouEm)}${de}`}
      endereco={terminou ? `/revisao/${videoId}` : `/assistir/${videoId}`}
      visto={terminou ? 1 : duracao ? parouEm / duracao : undefined}
    />
  )
}

export function CartaoDeVideo({ registro, aoRemover }: { registro: Guardado; aoRemover: () => void }) {
  const [confirmando, setConfirmando] = useState(false)
  const { videoId, titulo, duracao } = registro.legenda
  const onde = registro.terminou
    ? 'Assistido até o fim'
    : `Parou em ${emMinutos(registro.parouEm)}${duracao ? ` de ${emMinutos(duracao)}` : ''}`
  return (
    <li className="cartao-de-video">
      <img data-voo={videoId} src={capa(videoId)} alt="" loading="lazy" />
      <div>
        <h3>{titulo}</h3>
        <p className="area-do-cartao">
          <SimboloDaArea area={registro.aula.materia} />
          {`${NOMES_AREAS[registro.aula.materia]} · ${onde}`}
        </p>
        <div className="acoes-do-cartao">
          {registro.terminou ? <a href={`/revisao/${videoId}`}>Revisar</a> : <a href={`/assistir/${videoId}`}>Retomar</a>}
          {/* A aula pronta vem do código: não há o que refazer. */}
          {videoId !== videoPronto.id && <a href={`/preparar/${videoId}?refazer=1`}>Refazer a aula</a>}
          <button
            type="button"
            aria-label={confirmando ? `Confirmar remoção de ${titulo}` : `Remover ${titulo}`}
            className={confirmando ? 'confirmar' : ''}
            onClick={() => (confirmando ? aoRemover() : setConfirmando(true))}
            onBlur={() => setConfirmando(false)}
          >
            {confirmando ? 'Confirmar remoção' : 'Remover'}
          </button>
        </div>
        {confirmando && <p role="status">Apaga também os cartões, os momentos e as anotações deste vídeo.</p>}
      </div>
    </li>
  )
}
