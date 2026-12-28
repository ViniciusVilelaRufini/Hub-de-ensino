// Início: colar o link, escolher nível e momento, e os vídeos já estudados.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { videoPronto } from '../../shared/aulaPronta'
import { extrairTempo, extrairVideoId } from '../../shared/link'
import type { Nivel } from '../../shared/tipos'
import { guardados, type Guardado } from '../guardados'
import { memoria, revisaoDeHoje } from '../memoria'
import { Cabecalho } from '../partes/Cabecalho'
import { emMinutos } from '../partes/tempo'
import { comecar } from './comecar'
import { AVISO_DA_CONTA, RODAPE_GERAL, SEM_SERVIDOR } from './mensagens'

const ERROS: Record<string, ReactNode> = {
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

const capa = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`

function Cartao({ registro, aoRemover }: { registro: Guardado; aoRemover: () => void }) {
  const [confirmando, setConfirmando] = useState(false)
  const { videoId, titulo, duracao } = registro.legenda
  const onde = registro.terminou
    ? 'Assistido até o fim'
    : `Parou em ${emMinutos(registro.parouEm)}${duracao ? ` de ${emMinutos(duracao)}` : ''}`
  return (
    <li className="cartao-de-video">
      <img src={capa(videoId)} alt="" loading="lazy" />
      <div>
        <h3>{titulo}</h3>
        <p>{onde}</p>
        <div className="acoes-do-cartao">
          {registro.terminou ? <a href={`/revisao/${videoId}`}>Revisar</a> : <a href={`/assistir/${videoId}`}>Retomar</a>}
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
      </div>
    </li>
  )
}

export function Inicio({ busca }: { busca: string }) {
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
    const id = extrairVideoId(link)
    if (!id) return setErro('link-invalido')
    setErro(null)
    setConferindo(true)
    const falha = await comecar(id, { nivel, momento, t: extrairTempo(link) })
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
            <label htmlFor="link">Cole o link de um vídeo do YouTube</label>
            <div>
              <input
                id="link"
                type="text"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                value={link}
                placeholder="https://www.youtube.com/watch?v=…"
                aria-describedby="erro-link"
                aria-invalid={erro !== null && erro !== 'servidor'}
                onChange={(e) => {
                  setLink(e.target.value)
                  setErro(null)
                }}
              />
              <button type="submit" className="principal" disabled={conferindo}>
                Começar
              </button>
            </div>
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
              {AVISO_DA_CONTA} <a href="/demonstracao">Ver uma demonstração</a>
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
          <path stroke="#8e9297" strokeDasharray="3 5" d="M576 74H1152" />
        </svg>

        <section className="estudados">
          <h2 className="surge">
            Vídeos já <em>estudados</em>
          </h2>
          {ilegiveis > 0 && (
            <p className="erro-do-campo">
              {ilegiveis === 1 ? '1 aula guardada neste navegador não pôde ser lida' : `${ilegiveis} aulas guardadas neste navegador não puderam ser lidas`}
              . Nada foi apagado. Preparar o vídeo de novo usa a sua conta de IA outra vez.
            </p>
          )}
          {videos.length > 0 ? (
            <ul>
              {videos.map((v) => (
                <Cartao
                  key={v.legenda.videoId}
                  registro={v}
                  aoRemover={() => {
                    guardados.remover(v.legenda.videoId)
                    memoria.removerVideo(v.legenda.videoId)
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
                <img src={capa(videoPronto.id)} alt="" loading="lazy" />
                <span>Ver o exemplo: {videoPronto.titulo}</span>
              </a>
            </div>
          )}
        </section>
        <footer>{RODAPE_GERAL}</footer>
      </main>
    </div>
  )
}
