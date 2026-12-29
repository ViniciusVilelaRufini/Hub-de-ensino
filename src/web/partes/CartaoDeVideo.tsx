// Um vídeo estudado: onde parou, o caminho de volta e a remoção em dois cliques.
import { useState } from 'react'
import { videoPronto } from '../../shared/aulaPronta'
import { NOMES_AREAS } from '../../shared/tipos'
import type { Guardado } from '../guardados'
import { emMinutos } from './tempo'

export const capa = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`

export function CartaoDeVideo({ registro, aoRemover, naBiblioteca }: { registro: Guardado; aoRemover: () => void; naBiblioteca?: boolean }) {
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
        <p>{naBiblioteca ? `${NOMES_AREAS[registro.aula.materia]} · ${onde}` : onde}</p>
        <div className="acoes-do-cartao">
          {registro.terminou ? <a href={`/revisao/${videoId}`}>Revisar</a> : <a href={`/assistir/${videoId}`}>Retomar</a>}
          {/* A aula pronta vem do código: não há o que refazer. */}
          {naBiblioteca && videoId !== videoPronto.id && <a href={`/preparar/${videoId}?refazer=1`}>Refazer a aula</a>}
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
