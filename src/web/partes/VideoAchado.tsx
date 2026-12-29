// Um vídeo do YouTube que ainda não foi estudado: o cartão, o link de busca e as falhas da busca.
// Tudo que vem do YouTube é texto de fora: aparece só como texto.
import type { ReactNode } from 'react'
import type { Guardado } from '../guardados'
import type { Nivel } from '../../shared/tipos'
import { enderecoDePreparo } from '../telas/comecar'
import { emMinutos } from './tempo'

export type Video = { videoId: string; titulo: string; canal: string; duracao: number; capa: string }
export type ErroDeVideo = 'sem-chave' | 'chave-recusada' | 'limite'

export const FALHA_DOS_VIDEOS: Record<ErroDeVideo | 'indisponivel', ReactNode> = {
  'sem-chave': (
    <>
      Para ver os vídeos aqui, guarde uma chave gratuita do YouTube em <a href="/conectar">Conectar IA</a>.
    </>
  ),
  'chave-recusada': (
    <>
      O YouTube recusou a chave guardada. Confira em <a href="/conectar">Conectar IA</a>.
    </>
  ),
  limite: 'O limite de buscas de hoje acabou.',
  indisponivel: 'Não deu para buscar os vídeos agora.',
}

export function CartaoDoAchado({ video: v, nivel, momento }: { video: Video; nivel: Nivel; momento: Guardado['momento'] }) {
  return (
    <li className="cartao-de-video">
      <img src={v.capa} alt="" loading="lazy" />
      <div>
        <h3>{v.titulo}</h3>
        <p>
          {v.canal}
          {v.duracao > 0 ? ` · ${emMinutos(v.duracao)}` : ''}
        </p>
        <div className="acoes-do-cartao">
          {/* A preparação mostra o que será usado e só gasta com o clique. */}
          <a href={enderecoDePreparo(v.videoId, { nivel, momento, t: null })} aria-label={`Estudar este vídeo: ${v.titulo}`}>
            Estudar este vídeo
          </a>
        </div>
      </div>
    </li>
  )
}

export function BuscarNoYouTube({ q }: { q: string }) {
  return (
    <a
      className="botao-leve buscar-fora"
      href={`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`}
      target="_blank"
      rel="noopener noreferrer"
    >
      Buscar no YouTube
    </a>
  )
}
