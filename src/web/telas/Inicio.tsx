// Início: colar o link, escolher nível e momento, e os vídeos já estudados.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { videoPronto } from '../../shared/aulaPronta'
import { lerEntrada } from '../../shared/entrada'
import { extrairTempo } from '../../shared/link'
import type { Nivel } from '../../shared/tipos'
import { guardados, type Guardado } from '../guardados'
import { AvisoDeIlegiveis } from '../partes/AvisoDeIlegiveis'
import { Cabecalho } from '../partes/Cabecalho'
import { LinhaDeAjuda } from '../partes/LinhaDeAjuda'
import { capa, CartaoDeVideo } from '../partes/CartaoDeVideo'
import { apagarVideo } from '../refazer'
import { revisaoDeHoje } from '../revisaoDeHoje'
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

type Opcao<T> = [valor: T, nome: string, texto: string]

function Grupo<T extends string>(props: { titulo: string; nome: string; opcoes: Opcao<T>[]; valor: T; aoEscolher: (v: T) => void }) {
  return (
    <fieldset>
      <legend>{props.titulo}</legend>
      <div>
        {props.opcoes.map(([valor, nome, texto]) => (
          <label key={valor}>
            <span>
              <input type="radio" name={props.nome} checked={props.valor === valor} onChange={() => props.aoEscolher(valor)} />
              {nome}
            </span>
            <span>{texto}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function Inicio({ busca }: { busca: string }) {
  const avisos = useAvisos()
  const [vindo] = useState(() => new URLSearchParams(busca))
  const [link, setLink] = useState(vindo.get('link') ?? '')
  const [erro, setErro] = useState(vindo.get('erro'))
  const [nivel, setNivel] = useState<Nivel>('curioso')
  const [momento, setMomento] = useState<Guardado['momento']>('ao-vivo')
  const [conferindo, setConferindo] = useState(false)
  const [videos, setVideos] = useState(guardados.listar)
  const [ilegiveis] = useState(guardados.contarIlegiveis)
  const [paraRevisar, setParaRevisar] = useState(() => revisaoDeHoje().length)
  // A tela anterior grava ao sair, o que só acontece depois desta aparecer.
  useEffect(() => {
    setVideos(guardados.listar())
    setParaRevisar(revisaoDeHoje().length)
  }, [])

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    const entrada = lerEntrada(link)
    if (entrada.tipo === 'link-invalido') return setErro('link-invalido')
    if (entrada.tipo === 'pesquisa')
      return entrada.texto ? navegar(enderecoDaPesquisa(entrada.texto.slice(0, 300), { nivel, momento })) : setErro('vazio')
    setErro(null)
    setConferindo(true)
    const falha = await comecar(entrada.videoId, { nivel, momento, t: extrairTempo(link) })
    setConferindo(false)
    if (falha) setErro(falha)
  }

  return (
    <div className="tela entrada">
      <Cabecalho atual="/" />
      <main className="inicio">
        <div className="chamada">
          <h1 className="surge">
            Assista ao vídeo.
            <br />
            Entenda <em>a cena.</em>
          </h1>
          <p className="surge">O vídeo toca. Ao lado, a explicação, o desenho e o mapa do assunto.</p>
        </div>

        {paraRevisar > 0 && (
          <a className="aviso-do-dia" href="/hoje">
            Revisão do dia: {paraRevisar} {paraRevisar === 1 ? 'cartão' : 'cartões'} para hoje
          </a>
        )}

        <form className="novo-video surge" aria-label="Novo vídeo" noValidate onSubmit={enviar}>
          <div className="campo-do-link">
            <label htmlFor="link">O que você quer aprender? Escreva um assunto ou cole um link do YouTube</label>
            <div>
              <input
                id="link"
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={link}
                placeholder="Revolução Francesa ou https://www.youtube.com/watch?v=…"
                aria-describedby="erro-link"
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
            <LinhaDeAjuda />
            <p className="exemplos-de-assunto">Por exemplo: fotossíntese, Revolução Francesa, juros compostos ou figuras de linguagem.</p>
            <div id="erro-link" aria-live="polite">
              {erro && <p className="erro-do-campo">{ERROS[erro] ?? ERRO_DESCONHECIDO}</p>}
            </div>
          </div>
          <div className="escolhas-de-entrada">
            <Grupo<Nivel>
              titulo="Seu nível"
              nome="nivel"
              valor={nivel}
              aoEscolher={setNivel}
              opcoes={[
                ['curioso', 'Curioso', 'Explicações curtas, sem termos difíceis.'],
                ['estudante', 'Estudante', 'Termos técnicos, mais detalhes e perguntas.'],
              ]}
            />
            <Grupo<Guardado['momento']>
              titulo="Quando aprender"
              nome="momento"
              valor={momento}
              aoEscolher={setMomento}
              opcoes={[
                ['ao-vivo', 'Ao vivo', 'Os painéis acompanham o vídeo.'],
                ['no-final', 'No final', 'Só o vídeo. A revisão abre depois.'],
              ]}
            />
            <p className="nota-da-conta">
              {avisos.aula} <a href="/demonstracao">Ver uma demonstração</a>
            </p>
          </div>
        </form>

        <svg className="traco" viewBox="0 0 1152 110" aria-hidden="true">
          <path
            className="desenha"
            pathLength={1}
            stroke="var(--laranja)"
            d="M0 74H90q10-16 20 0h14l5 8 10-66 12 80 7-22h18q15-24 30 0H300q10-16 20 0h14l5 8 10-66 12 80 7-22h18q15-24 30 0H576"
          />
          <path className="desenha depois" pathLength={1} stroke="var(--azul)" d="M576 74C660 74 690 12 744 12S810 100 870 100S940 12 996 12S1060 74 1152 74" />
          <path stroke="var(--traco)" strokeDasharray="3 5" d="M576 74H1152" />
        </svg>

        <section className="estudados">
          <h2 className="surge">
            Vídeos já <em>estudados</em>
          </h2>
          <AvisoDeIlegiveis quantas={ilegiveis} />
          {videos.length > 0 ? (
            <ul>
              {videos.slice(0, 3).map((v) => (
                <CartaoDeVideo
                  key={v.legenda.videoId}
                  registro={v}
                  aoRemover={() => {
                    apagarVideo(v.legenda.videoId)
                    setVideos(guardados.listar())
                    setParaRevisar(revisaoDeHoje().length)
                  }}
                />
              ))}
            </ul>
          ) : (
            <div className="sem-videos">
              <p>Nenhum vídeo por aqui ainda.</p>
              <p>Cole um link lá em cima para começar. Cada vídeo que você assistir fica guardado aqui, com a revisão pronta.</p>
              <a href={`/assistir/${videoPronto.id}`}>
                <img data-voo={videoPronto.id} src={capa(videoPronto.id)} alt="" loading="lazy" />
                <span>Ver o exemplo: {videoPronto.titulo}</span>
              </a>
            </div>
          )}
          {videos.length > 3 && (
            <a className="ver-todos" href="/biblioteca">
              Ver todos
            </a>
          )}
        </section>
        <footer>{RODAPE_GERAL}</footer>
      </main>
    </div>
  )
}
