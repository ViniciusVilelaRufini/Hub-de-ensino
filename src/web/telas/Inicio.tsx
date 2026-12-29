// Início: pesquisar ou colar um link, continuar um vídeo e rever os cartões do dia.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { videoPronto } from '../../shared/aulaPronta'
import { lerEntrada } from '../../shared/entrada'
import { extrairTempo } from '../../shared/link'
import type { Nivel } from '../../shared/tipos'
import { guardados, type Guardado } from '../guardados'
import { consultarAula } from '../api'
import { AvisoDeIlegiveis } from '../partes/AvisoDeIlegiveis'
import { Cabecalho } from '../partes/Cabecalho'
import { Escolha } from '../partes/Escolha'
import { ComoFunciona } from '../partes/ComoFunciona'
import { CartaoSimples, VideoParaContinuar } from '../partes/CartaoDeVideo'
import { revisaoDeHoje } from '../revisaoDeHoje'
import { aulaEmMemoria, transcricaoColada } from '../preparo'
import { navegar } from '../rota'
import { comecar } from './comecar'
import { RODAPE_GERAL, SEM_SERVIDOR } from './mensagens'
import { useAvisos } from '../avisos'
import { enderecoDaPesquisa } from './Pesquisar'

const ERROS: Record<string, ReactNode> = {
  vazio: 'Escreva um assunto ou cole um link antes de começar.',
  'link-invalido': (
    <>
      <strong>Este link não é de um vídeo do YouTube.</strong> Confira se ele começa com youtube.com ou youtu.be e cole de novo.
    </>
  ),
  'video-bloqueado': (
    <>
      <strong>Este vídeo só pode ser visto no próprio YouTube.</strong> O dono não permite exibir em outros sites. Tente outro vídeo
      sobre o mesmo assunto.
    </>
  ),
  'video-indisponivel': (
    <>
      <strong>Este vídeo está indisponível.</strong> Ele pode ter sido removido ou ser privado. Tente outro.
    </>
  ),
  limite: (
    <>
      <strong>O YouTube limitou os pedidos por agora.</strong> Espere alguns minutos e tente de novo.
    </>
  ),
  servidor: SEM_SERVIDOR,
  'sem-aula': 'Esse vídeo ainda não tem aula. Cole o link dele para preparar uma.',
  'legenda-longa': 'Esta legenda é grande demais para virar uma aula.',
}
const ERRO_DESCONHECIDO = 'Não deu para ler este vídeo. Tente de novo ou escolha outro.'

/** A fileira na tela mais larga; nas menores o CSS mostra menos. Os outros ficam na Biblioteca. */
const NA_FILEIRA = 4

/** O vídeo novo é cobrado, a menos que o hub já tenha a aula dele ou a esteja preparando. Na dúvida, é. */
function useVaiCustar(videoId: string | null, falhas: number): boolean {
  const [semCusto, setSemCusto] = useState<string | null>(null)
  useEffect(() => {
    setSemCusto(null)
    if (videoId === null) return
    const pedido = new AbortController()
    consultarAula(videoId, transcricaoColada(videoId), pedido.signal).then(
      (estado) => !pedido.signal.aborted && estado !== 'nova' && setSemCusto(videoId),
      () => {},
    )
    return () => pedido.abort()
    // Depois de uma falha ao começar, a resposta de antes pode não valer mais.
  }, [videoId, falhas])
  return videoId !== null && semCusto !== videoId
}

export function Inicio({ busca }: { busca: string }) {
  const avisos = useAvisos()
  const [vindo] = useState(() => new URLSearchParams(busca))
  const [link, setLink] = useState(vindo.get('link') ?? '')
  const [erro, setErro] = useState(vindo.get('erro'))
  const [nivel, setNivel] = useState<Nivel>('curioso')
  const [momento, setMomento] = useState<Guardado['momento']>('ao-vivo')
  const [conferindo, setConferindo] = useState(false)
  const [falhas, setFalhas] = useState(0)
  const [videos, setVideos] = useState(guardados.listar)
  const [ilegiveis] = useState(guardados.contarIlegiveis)
  const [paraRevisar, setParaRevisar] = useState(() => revisaoDeHoje().length)
  // A tela anterior grava ao sair, o que só acontece depois desta aparecer.
  useEffect(() => {
    setVideos(guardados.listar())
    setParaRevisar(revisaoDeHoje().length)
  }, [])

  // "Começar" com um link prepara a aula na hora: é aqui que a pessoa fica sabendo do custo.
  const entrada = lerEntrada(link)
  const videoNovo =
    entrada.tipo === 'video' &&
    entrada.videoId !== videoPronto.id &&
    !videos.some((v) => v.legenda.videoId === entrada.videoId) &&
    !aulaEmMemoria(entrada.videoId)
      ? entrada.videoId
      : null
  const vaiCustar = useVaiCustar(videoNovo, falhas)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (entrada.tipo === 'link-invalido') return setErro('link-invalido')
    if (entrada.tipo === 'pesquisa')
      return entrada.texto ? navegar(enderecoDaPesquisa(entrada.texto.slice(0, 300), { nivel, momento })) : setErro('vazio')
    setErro(null)
    setConferindo(true)
    const falha = await comecar(entrada.videoId, { nivel, momento, t: extrairTempo(link) })
    setConferindo(false)
    if (falha) {
      setErro(falha)
      setFalhas((n) => n + 1)
    }
  }

  return (
    <div className="tela entrada">
      <Cabecalho atual="/" />
      <main className="inicio">
        <form className="novo-video surge" aria-label="Novo vídeo" noValidate onSubmit={enviar}>
          <h1>
            <label htmlFor="link">O que você quer aprender?</label>
          </h1>
          <p className="o-que-faz">
            O hub transforma vídeos do YouTube em aulas, com explicação, desenhos e mapa mental ao lado do vídeo.
          </p>
          <div className="campo-do-link">
            <input
              id="link"
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={link}
              placeholder="Um assunto ou link do YouTube"
              aria-describedby="aviso-do-campo"
              aria-invalid={erro !== null && erro !== 'servidor' && erro !== 'sem-aula'}
              onChange={(e) => {
                setLink(e.target.value)
                setErro(null)
              }}
            />
            <button type="submit" className="principal" disabled={conferindo} aria-busy={conferindo}>
              Começar
            </button>
          </div>
          <div id="aviso-do-campo" aria-live="polite">
            {erro && <p className="erro-do-campo">{ERROS[erro] ?? ERRO_DESCONHECIDO}</p>}
            {vaiCustar && <p className="nota-discreta">{avisos.aula}</p>}
          </div>
          <div className="escolhas-de-entrada">
            <Escolha<Nivel>
              rotulo="Seu nível"
              valor={nivel}
              aoEscolher={setNivel}
              opcoes={[
                ['curioso', 'Curioso'],
                ['estudante', 'Estudante'],
              ]}
            />
            <Escolha<Guardado['momento']>
              rotulo="Quando aprender"
              valor={momento}
              aoEscolher={setMomento}
              opcoes={[
                ['ao-vivo', 'Ao vivo'],
                ['no-final', 'No final'],
              ]}
            />
            <a href="/demonstracao">Ver uma demonstração</a>
          </div>
        </form>

        <section className="continuar surge" data-quantos={videos.length} aria-labelledby="continuar">
          <div className="topo-da-secao">
            <h2 id="continuar">{videos.length > 0 ? 'Continuar' : 'Comece por um exemplo'}</h2>
            {paraRevisar > 0 && (
              <a href="/hoje">
                {paraRevisar} {paraRevisar === 1 ? 'cartão' : 'cartões'} para rever hoje
              </a>
            )}
            {videos.length > 1 && (
              <a className="ver-todos" href="/biblioteca">
                Ver todos ({videos.length})
              </a>
            )}
          </div>
          <AvisoDeIlegiveis quantas={ilegiveis} />
          <ul>
            {videos.slice(0, NA_FILEIRA).map((v) => (
              <VideoParaContinuar key={v.legenda.videoId} registro={v} />
            ))}
            {videos.length === 0 && (
              <CartaoSimples
                id={videoPronto.id}
                titulo={videoPronto.titulo}
                nome={`Ver o exemplo: ${videoPronto.titulo}`}
                endereco={`/assistir/${videoPronto.id}`}
              />
            )}
          </ul>
        </section>

        <ComoFunciona />

        <footer>
          <p>{RODAPE_GERAL}</p>
        </footer>
      </main>
    </div>
  )
}
