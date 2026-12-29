// Início: pesquisar ou colar um link, continuar um vídeo e rever os cartões do dia.
import { useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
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
import { assinar, aulaEmMemoria, lerPreparo, transcricaoColada } from '../preparo'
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
  'agora-custa': 'Esta aula deixou de ser de graça: ela não está mais pronta no hub. Para preparar mesmo assim, clique em Começar de novo.',
  'legenda-longa': 'Esta legenda é grande demais para virar uma aula.',
}
const ERRO_DESCONHECIDO = 'Não deu para ler este vídeo. Tente de novo ou escolha outro.'

/** A fileira na tela mais larga; nas menores o CSS mostra menos. Os outros ficam na Biblioteca. */
const NA_FILEIRA = 4

const consultar = (videoId: string, sinal: AbortSignal) => consultarAula(videoId, transcricaoColada(videoId), sinal)

/** Quanto a conferência do Começar pode demorar antes de contar como servidor fora do ar. */
const PRAZO_MS = 5000

/** A aula continua de graça? Sem resposta não se sabe: é falha do servidor, não uma cobrança. */
async function conferirAgora(videoId: string): Promise<'de-graca' | 'agora-custa' | 'servidor'> {
  const pedido = new AbortController()
  let prazo: ReturnType<typeof setTimeout> | undefined
  const demorou = new Promise<never>((_, falhou) => {
    prazo = setTimeout(() => {
      falhou(new Error('demorou'))
      pedido.abort()
    }, PRAZO_MS)
  })
  try {
    return (await Promise.race([consultar(videoId, pedido.signal), demorou])) === 'nova' ? 'agora-custa' : 'de-graca'
  } catch {
    return 'servidor'
  } finally {
    clearTimeout(prazo)
  }
}

/**
 * O vídeo novo é cobrado, a menos que o hub já tenha a aula dele ou a esteja preparando. Na dúvida, é.
 * A resposta só vale para a preparação e as falhas de quando foi dada: cancelada, por exemplo, volta
 * a avisar na mesma hora, antes de perguntar de novo. `olhada` só pergunta outra vez.
 */
function useVaiCustar(videoId: string | null, falhas: number, olhada: number): boolean {
  const preparo = useSyncExternalStore(assinar, lerPreparo)
  const chave = `${videoId} ${falhas} ${preparo?.id} ${preparo?.fase}`
  const [semCusto, setSemCusto] = useState<string | null>(null)
  useEffect(() => {
    if (videoId === null) return
    const pedido = new AbortController()
    const chegou = (semCusto: boolean) => !pedido.signal.aborted && setSemCusto(semCusto ? chave : null)
    consultar(videoId, pedido.signal).then((estado) => chegou(estado !== 'nova'), () => chegou(false))
    return () => pedido.abort()
  }, [videoId, chave, olhada])
  return videoId !== null && semCusto !== chave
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
  // Outra aba pode ter guardado, apagado ou cancelado: ao voltar para esta, confere.
  const [olhada, setOlhada] = useState(0)
  useEffect(() => {
    const olhar = () => {
      setVideos(guardados.listar())
      setOlhada((n) => n + 1)
    }
    window.addEventListener('focus', olhar)
    return () => window.removeEventListener('focus', olhar)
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
  const vaiCustar = useVaiCustar(videoNovo, falhas, olhada)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (entrada.tipo === 'link-invalido') return setErro('link-invalido')
    if (entrada.tipo === 'pesquisa')
      return entrada.texto ? navegar(enderecoDaPesquisa(entrada.texto.slice(0, 300), { nivel, momento })) : setErro('vazio')
    setErro(null)
    setConferindo(true)
    // Sem o aviso do custo na tela, só começa o que continua de graça: a última conferência é agora.
    const { videoId } = entrada
    const temAula = videoId === videoPronto.id || (aulaEmMemoria(videoId) ?? guardados.ler(videoId)) !== null
    if (!vaiCustar && !temAula) {
      const antes = window.location.href
      const resposta = await conferirAgora(videoId)
      if (window.location.href !== antes) return setConferindo(false)
      if (resposta !== 'de-graca') {
        setConferindo(false)
        setVideos(guardados.listar())
        setFalhas((n) => n + 1)
        return setErro(resposta)
      }
    }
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
              aria-invalid={erro !== null && erro !== 'servidor' && erro !== 'sem-aula' && erro !== 'agora-custa'}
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
