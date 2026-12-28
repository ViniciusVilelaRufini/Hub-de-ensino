// Pesquisar um assunto: primeiro o que já está no hub, depois vídeos e artigos. Cada parte carrega e falha
// sozinha. O que vem do YouTube é texto de fora: aparece só como texto.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { lerEntrada } from '../../shared/entrada'
import type { Nivel } from '../../shared/tipos'
import type { ItemDoHub } from '../api'
import { Artigos } from '../partes/Artigos'
import { Cabecalho } from '../partes/Cabecalho'
import { Escolha } from '../partes/Escolha'
import { Andamento, AVISO_DA_PERGUNTA, AvisoDeEmergencia, usePergunta } from '../partes/Resposta'
import { Secao, useParte } from '../partes/Parte'
import { emMinutos } from '../partes/tempo'
import { navegar } from '../rota'
import { RODAPE_GERAL } from './mensagens'

type Video = { videoId: string; titulo: string; canal: string; duracao: number; capa: string }
type ErroDeVideo = 'sem-chave' | 'chave-recusada' | 'limite'

const FALHA_DOS_VIDEOS: Record<ErroDeVideo | 'indisponivel', ReactNode> = {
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

/** A resposta escrita, com fontes. Só com o clique: pode ser cobrada. */
function ComFontes({ q }: { q: string }) {
  const pergunta = usePergunta(null)
  const [nivel, setNivel] = useState<Nivel>('curioso')
  const conectar = `/conectar?voltar=${encodeURIComponent(`/pesquisar?${new URLSearchParams({ q })}`)}`
  return (
    <section className="parte-da-pesquisa" aria-label="Resposta com fontes">
      <h2>Resposta com fontes</h2>
      <div>
        <button type="button" className="principal" disabled={pergunta.fase.fase === 'enviando'} onClick={() => pergunta.enviar(q)}>
          Responder com a IA
        </button>
        <p className="aviso-da-cobranca">{AVISO_DA_PERGUNTA}</p>
        {pergunta.fase.fase === 'pronta' && (
          <Escolha<Nivel>
            rotulo="Nível"
            opcoes={[['curioso', 'Curioso'], ['estudante', 'Estudante']]}
            valor={nivel}
            aoEscolher={setNivel}
          />
        )}
        <div className="resultado-da-pergunta" aria-live="polite">
          <Andamento pergunta={pergunta} nivel={nivel} conectar={conectar} />
        </div>
      </div>
    </section>
  )
}

function DoHub({ q }: { q: string }) {
  const parte = useParte<ItemDoHub>('hub', q)
  return (
    <Secao nome="No seu hub">
      {parte === null ? (
        <p>Procurando no seu hub…</p>
      ) : 'erro' in parte ? (
        <p>Não deu para procurar no seu hub.</p>
      ) : parte.itens.length === 0 ? (
        <p>Nada no seu hub sobre isso ainda.</p>
      ) : (
        <ul className="achados-do-hub">
          {parte.itens.map((item) => (
            <li key={item.id}>
              <h3>{item.titulo}</h3>
              <p>{item.texto.curioso || item.texto.estudante}</p>
              {item.termos.map((t) => (
                <p key={t.termo} className="termo-achado">
                  <strong>{t.termo}</strong>: {t.significado}
                </p>
              ))}
              <a href={`/assistir/${item.videoId}`}>Ver no vídeo</a>
            </li>
          ))}
        </ul>
      )}
    </Secao>
  )
}

function Videos({ q }: { q: string }) {
  const parte = useParte<Video, ErroDeVideo>('videos', q)
  return (
    <Secao nome="Vídeos">
      {parte === null ? (
        <p>Buscando vídeos…</p>
      ) : 'erro' in parte ? (
        <p>{FALHA_DOS_VIDEOS[parte.erro] ?? FALHA_DOS_VIDEOS.indisponivel}</p>
      ) : parte.itens.length === 0 ? (
        <p>Nenhum vídeo encontrado.</p>
      ) : (
        <ul className="achados-de-video">
          {parte.itens.map((v) => (
            <li key={v.videoId} className="cartao-de-video">
              <img src={v.capa} alt="" loading="lazy" />
              <div>
                <h3>{v.titulo}</h3>
                <p>
                  {v.canal}
                  {v.duracao > 0 ? ` · ${emMinutos(v.duracao)}` : ''}
                </p>
                <div className="acoes-do-cartao">
                  {/* A preparação mostra o que será usado e só gasta com o clique. */}
                  <a href={`/preparar/${v.videoId}?nivel=curioso&momento=ao-vivo`} aria-label={`Estudar este vídeo: ${v.titulo}`}>
                    Estudar este vídeo
                  </a>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <a
        className="botao-leve buscar-fora"
        href={`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        Buscar no YouTube
      </a>
    </Secao>
  )
}

export function Pesquisar({ busca }: { busca: string }) {
  const q = (new URLSearchParams(busca).get('q') ?? '').trim().slice(0, 300)
  const [texto, setTexto] = useState(q)
  useEffect(() => setTexto(q), [q])

  // Só Enter ou o botão buscam: cada busca de vídeos gasta uma das do dia.
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const entrada = lerEntrada(texto)
    if (entrada.tipo === 'video') navegar(`/preparar/${entrada.videoId}?nivel=curioso&momento=ao-vivo`)
    else if (entrada.tipo === 'pesquisa' && entrada.texto) navegar(`/pesquisar?${new URLSearchParams({ q: entrada.texto.slice(0, 300) })}`)
  }

  return (
    <div className="tela entrada pesquisa">
      <Cabecalho />
      <main>
        <h1 className="surge">
          O que você quer <em>aprender?</em>
        </h1>
        <AvisoDeEmergencia pergunta={q} />
        <form className="campo-da-pesquisa" role="search" onSubmit={enviar}>
          <input type="search" aria-label="Assunto ou dúvida" value={texto} maxLength={300} onChange={(e) => setTexto(e.target.value)} />
          <button type="submit" className="principal">
            Pesquisar
          </button>
        </form>
        {q && (
          // A chave descarta as respostas da pergunta anterior.
          <div className="partes-da-pesquisa" key={q}>
            <DoHub q={q} />
            <Videos q={q} />
            <ComFontes q={q} />
            <Artigos texto={q} />
          </div>
        )}
        <footer>
          <p>{RODAPE_GERAL}</p>
        </footer>
      </main>
    </div>
  )
}
