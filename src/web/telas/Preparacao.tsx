// Preparação: as etapas reais do servidor, os avisos antes de gastar e as falhas.
import { SeletorDeTema } from '../partes/SeletorDeTema'
import { useEffect, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react'
import { videoPronto } from '../../shared/aulaPronta'
import { lerTitulo } from '../api'
import { useCliqueQuePaga } from '../cliqueQuePaga'
import { conferirAgora, useGasto } from '../gasto'
import { guardados } from '../guardados'
import { aulaEmMemoria, assinar, cancelar, enviarTranscricao, gerar, lerPreparo, tentarDeNovo, urlDoVideo, type Escolhas, type Preparo } from '../preparo'
import { Assunto } from '../partes/Assunto'
import { emMinutos } from '../partes/tempo'
import type { SemResposta } from '../prazo'
import { navegar, telaDeOrigem } from '../rota'
import { registroDoVideo } from '../registroPronto'
import { comecar, comecarDeNovo } from './comecar'
import { PlanoChatGPT } from '../partes/PlanoChatGPT'
import { Custo } from '../partes/Resposta'
import { SEM_RESPOSTA, SEM_SERVIDOR } from './mensagens'
import { useAvisos } from '../avisos'

const PASSOS = ['Lendo a legenda', 'Buscando artigos', 'Encontrando os assuntos', 'Montando os diagramas']
const PASSO_DA_ETAPA = { artigos: 1, assuntos: 2, diagramas: 3 }
const ABRIR_EM_MS = 2500

const FALHAS: Record<Extract<Preparo, { fase: 'falhou' }>['erro'], string> = {
  'sem-acesso': 'A sua conta de IA não deu acesso. Abra Conectar IA e confira a chave ou o login.',
  'sem-credito': 'A sua conta de IA está sem crédito. Adicione crédito no site do provedor e tente de novo.',
  limite: 'O provedor de IA limitou os pedidos por agora. Espere um pouco e tente de novo.',
  recusada: 'A IA não quis preparar esta aula.',
  indisponivel: 'A IA não respondeu. Confira a internet e tente de novo.',
  'resposta-invalida': 'A IA respondeu de um jeito que não deu para usar. Tente de novo.',
  restrito: 'O ChatGPT não permitiu o uso do plano daqui: pode ser a região ou uma regra da conta. Abra Conectar IA para usar uma chave de API.',
  'plano-indisponivel': 'O uso do plano não está disponível para esta conta do ChatGPT. Abra Conectar IA para usar uma chave de API.',
  'sem-conexao': 'Nenhuma IA conectada. Abra Conectar IA.',
  'legenda-longa': 'Esta legenda é grande demais para virar uma aula.',
  servidor: SEM_SERVIDOR,
}

const AVISOS_DA_TRANSCRICAO = {
  vazia: 'Não achamos falas nesse texto. Cole a transcrição e tente de novo.',
  longa: 'Este texto é grande demais para virar uma aula.',
  servidor: SEM_SERVIDOR,
}

function escolhasDoEndereco(busca: string): Escolhas {
  const p = new URLSearchParams(busca)
  const t = p.get('t')?.trim() ? Number(p.get('t')) : NaN
  return {
    nivel: p.get('nivel') === 'estudante' ? 'estudante' : 'curioso',
    momento: p.get('momento') === 'no-final' ? 'no-final' : 'ao-vivo',
    t: Number.isFinite(t) && t >= 0 ? t : null,
  }
}

const assistir = (id: string, t: number | null, substituir = false) =>
  navegar(`/assistir/${id}${t === null ? '' : `?t=${t}`}`, { substituir })

/** Gerando, sair pelos links do topo cancelaria com um clique uma aula já sendo paga: antes pergunta. */
function Moldura({ children, gerando = false }: { children: ReactNode; gerando?: boolean }) {
  const [saindo, setSaindo] = useState(false)
  const conferir = (e: { preventDefault(): void }) => {
    if (!gerando) return
    e.preventDefault()
    setSaindo(true)
  }
  return (
    <div className="tela entrada">
      <header className="topo-de-entrada">
        <div>
          <div className="marca-e-tema">
            <a className="marca" href="/" onClick={conferir}>
              <span aria-hidden="true" />
              Hub de ensino
            </a>
            <SeletorDeTema />
          </div>
          <a className="link-do-topo" href="/" onClick={conferir}>
            Trocar de vídeo
          </a>
        </div>
      </header>
      {gerando && saindo && (
        <div className="confirmar-saida" role="alert">
          <p>A aula está sendo preparada. Sair agora cancela, e o que já foi usado pode ser cobrado.</p>
          <div className="botoes">
            <button type="button" className="principal" onClick={() => setSaindo(false)}>
              Continuar preparando
            </button>
            <button
              type="button"
              className="botao-leve"
              onClick={() => {
                navegar('/', { junto: cancelar })
              }}
            >
              Sair e cancelar
            </button>
          </div>
        </div>
      )}
      <main className="preparacao">{children}</main>
    </div>
  )
}

function Relogio({ desde }: { desde: number }) {
  const [agora, setAgora] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  return <p className="tempo-de-preparo">Tempo: {emMinutos(Math.max(0, agora - desde) / 1000)}</p>
}

const nomeDas = (e: Escolhas) =>
  `${e.nivel === 'curioso' ? 'Curioso' : 'Estudante'} · ${e.momento === 'ao-vivo' ? 'Ao vivo' : 'No final'}`

function Capa({ id, lendo, children }: { id: string; lendo?: boolean; children: ReactNode }) {
  return (
    <div className="video-em-preparo">
      <div data-voo={id} className={lendo ? 'capa lendo' : 'capa'}>
        <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" />
      </div>
      <div>{children}</div>
    </div>
  )
}

const SEM_GASTO = {
  guardada: 'Esta aula já está guardada no hub: preparar não custa nada.',
  andando: 'Esta aula ainda está sendo preparada: o botão acompanha a mesma, sem pagar de novo.',
}

const AVISOS_DO_CLIQUE = {
  ...SEM_RESPOSTA,
  'agora-custa': 'Esta aula deixou de ser de graça: ela não está mais pronta no hub. Para preparar mesmo assim, clique de novo.',
}

/** O aviso da cobrança; quando o servidor sabe que não vai cobrar, diz isso no lugar. */
function AvisoDoGasto({ estado, refazendo }: { estado: 'guardada' | 'andando' | 'nova'; refazendo?: boolean }) {
  const avisos = useAvisos()
  if (estado !== 'nova') return <p>{SEM_GASTO[estado]}</p>
  return (
    <>
      <p>{refazendo ? avisos.novaAula : avisos.aula}</p>
      <PlanoChatGPT />
    </>
  )
}

/** Antes de a pessoa mandar preparar: qual vídeo é, com o que já escolheu. */
function VideoEscolhido({ id, escolhas }: { id: string; escolhas: Escolhas }) {
  const [titulo, setTitulo] = useState<string | null>(null)
  useEffect(() => void lerTitulo(urlDoVideo(id)).then(setTitulo), [id])
  return (
    <Capa id={id}>
      {titulo && <h2>{titulo}</h2>}
      <p>{nomeDas(escolhas)}</p>
    </Capa>
  )
}

export function Preparacao({ id, busca }: { id: string; busca: string }) {
  const avisos = useAvisos()
  const atual = useSyncExternalStore(assinar, lerPreparo)
  const preparo = atual?.id === id ? atual : null
  const paraRefazer = new URLSearchParams(busca).has('refazer')
  const temAula = id === videoPronto.id || (guardados.ler(id) ?? aulaEmMemoria(id)) !== null
  const jaTemAula = !preparo && !paraRefazer && temAula
  /** A aula que se quer refazer; a pronta vem do código e não se refaz. */
  const antiga = !preparo && paraRefazer && id !== videoPronto.id ? registroDoVideo(id) : null
  const semOQueRefazer = !preparo && paraRefazer && !antiga
  const [semResposta, setSemResposta] = useState<keyof typeof AVISOS_DO_CLIQUE | null>(null)
  const [ocupado, setOcupado] = useState(false)
  /** De onde a pessoa veio; aberta direto pelo endereço, o início. */
  const [origem] = useState(() => telaDeOrigem() ?? '/')
  const fase = preparo?.fase ?? 'antes'
  // Refazer sempre paga, e da transcrição ainda não colada não há o que perguntar.
  const podeSerDeGraca = (fase === 'antes' && !paraRefazer && !jaTemAula) || ((fase === 'confirmar' || fase === 'falhou') && !preparo?.refazendo)
  const gasto = useGasto(id, preparo?.legenda, podeSerDeGraca ? fase : null)
  const { recusar, segurar } = useCliqueQuePaga(`${fase} ${gasto.estado === 'nova'}`)
  useEffect(() => setSemResposta(null), [fase])

  /** Todo botão que paga passa por aqui. Com "sem custo" na tela, confere de novo: só começa o que continua de graça. */
  const aoPagar = (iniciar: () => Promise<SemResposta | null> | void) => async (e: MouseEvent) => {
    if (recusar(e)) return
    setOcupado(true)
    setSemResposta(null)
    if (gasto.estado !== 'nova') {
      const [antes, endereco] = [lerPreparo(), window.location.href]
      const resposta = await conferirAgora(id, preparo?.legenda)
      // Desistiu, ou saiu da tela, enquanto conferia.
      if (lerPreparo() !== antes || window.location.href !== endereco) return setOcupado(false)
      if (resposta !== 'de-graca') {
        gasto.passouACustar()
        setSemResposta(resposta)
        return setOcupado(false)
      }
    }
    setSemResposta((await iniciar()) ?? null)
    setOcupado(false)
  }
  const avisoDoClique = semResposta && (
    <p className="erro-do-campo" role="alert">
      {AVISOS_DO_CLIQUE[semResposta]}
    </p>
  )

  useEffect(() => {
    if (jaTemAula || (semOQueRefazer && temAula)) navegar(`/assistir/${id}`, { substituir: true })
    else if (semOQueRefazer) navegar(`/?erro=sem-aula&link=${encodeURIComponent(urlDoVideo(id))}`, { substituir: true })
  }, [jaTemAula, semOQueRefazer, temAula, id])

  useEffect(() => {
    if (preparo?.fase === 'recusado')
      navegar(`/?erro=${preparo.erro}&link=${encodeURIComponent(urlDoVideo(id))}`, { substituir: true })
    // Com um aviso na tela, a pessoa abre quando tiver lido.
    if (preparo?.fase === 'pronta' && preparo.guardou && !preparo.semArtigos && !preparo.removido && preparo.aula.cenas.length > 0) {
      const espera = setTimeout(() => assistir(id, preparo.escolhas.t, true), ABRIR_EM_MS)
      return () => clearTimeout(espera)
    }
  }, [preparo, id])

  if (jaTemAula || semOQueRefazer) return null

  if (antiga)
    return (
      <Moldura>
        <Capa id={id}>
          <h2>{antiga.legenda.titulo}</h2>
          <p>{nomeDas({ ...antiga, t: null })}</p>
        </Capa>
        <div className="lado-do-preparo">
          <h1>
            Refazer <em>a aula</em>
          </h1>
          <p>{avisos.novaAula}</p>
          <p>
            A aula atual só é trocada quando a nova estiver pronta. O ponto do vídeo e os momentos ficam; respostas e cartões deste vídeo
            recomeçam.
          </p>
          <div className="botoes">
            <button
              type="button"
              className="principal"
              disabled={ocupado}
              aria-busy={ocupado}
              onKeyDown={segurar}
              onClick={aoPagar(() => comecarDeNovo(antiga))}
            >
              Refazer a aula
            </button>
            <a className="secundario" href={origem}>
              Manter a atual
            </a>
          </div>
          {avisoDoClique}
        </div>
      </Moldura>
    )

  // Recarregar ou abrir o endereço direto nunca gasta sozinho.
  if (!preparo) {
    const escolhas = escolhasDoEndereco(busca)
    return (
      <Moldura>
        <VideoEscolhido id={id} escolhas={escolhas} />
        <div className="lado-do-preparo">
          <h1>
            Preparar <em>a aula</em>
          </h1>
          <AvisoDoGasto estado={gasto.estado} />
          <button
            type="button"
            className="principal"
            disabled={ocupado}
            aria-busy={ocupado}
            onKeyDown={segurar}
            onClick={aoPagar(() => comecar(id, escolhas))}
          >
            Preparar a aula
          </button>
          {avisoDoClique}
        </div>
      </Moldura>
    )
  }

  const { legenda, escolhas } = preparo
  // Recusado, a tela fica como estava até a do início chegar.
  const lendo = preparo.fase === 'lendo' || preparo.fase === 'recusado'
  const passo = preparo.fase === 'gerando' ? PASSO_DA_ETAPA[preparo.etapa] : 0
  const sair = () => navegar(origem, { junto: cancelar })
  const cancelarPreparo = (
    <button type="button" className="botao-leve" onClick={sair}>
      Cancelar
    </button>
  )

  return (
    <Moldura gerando={preparo.fase === 'gerando'}>
      <Capa id={id} lendo={lendo || preparo.fase === 'gerando'}>
        {legenda && <h2>{legenda.titulo}</h2>}
        <p>
          {legenda?.duracao ? `${emMinutos(legenda.duracao)} · ` : ''}
          {nomeDas(escolhas)}
        </p>
      </Capa>

      <div className="lado-do-preparo">
        {(lendo || preparo.fase === 'gerando') && (
          <>
            <h1>
              Preparando <em>sua aula</em>
            </h1>
            <ol className="etapas" aria-live="polite">
              {PASSOS.map((nome, i) => (
                <li key={nome} aria-current={i === passo ? 'step' : undefined} className={i < passo ? 'feita' : ''}>
                  <span aria-hidden="true">{i < passo ? '✓' : i + 1}</span>
                  <span>{nome}</span>
                  {i < passo && <span>pronto</span>}
                </li>
              ))}
            </ol>
            <Relogio desde={preparo.desde} />
            <div className="rodape-do-preparo">
              <p>O vídeo abre sozinho quando tudo estiver pronto.</p>
              {cancelarPreparo}
            </div>
          </>
        )}

        {preparo.fase === 'sem-legenda' && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void enviarTranscricao(String(new FormData(e.currentTarget).get('transcricao')))
            }}
          >
            <h1>
              Este vídeo está <em>sem legenda</em>
            </h1>
            <p>É pela legenda que encontramos os assuntos. Se você tiver a transcrição, cole aqui e seguimos do mesmo jeito.</p>
            <div className="cartao-da-transcricao">
              <label htmlFor="transcricao">Transcrição do vídeo</label>
              <textarea
                id="transcricao"
                name="transcricao"
                rows={7}
                required
                placeholder={'0:48  Ele não responde!\n2:15  Ele está em fibrilação! Afasta!'}
              />
              <p>Com os tempos de cada fala, os painéis acompanham melhor o vídeo.</p>
              {preparo.aviso && (
                <p className="erro-do-campo" role="alert">
                  {AVISOS_DA_TRANSCRICAO[preparo.aviso]}
                </p>
              )}
              <AvisoDoGasto estado="nova" />
              <div className="botoes">
                <button
                  type="submit"
                  className="principal"
                  disabled={preparo.enviando}
                  aria-busy={preparo.enviando}
                  onKeyDown={segurar}
                  onClick={(e) => recusar(e) && e.preventDefault()}
                >
                  Usar a transcrição
                </button>
                <button type="button" className="secundario" disabled={preparo.enviando} onKeyDown={segurar} onClick={aoPagar(tentarDeNovo)}>
                  Tentar ler de novo
                </button>
              </div>
            </div>
          </form>
        )}

        {preparo.fase === 'confirmar' && (
          <>
            <h1>
              Antes de <em>preparar</em>
            </h1>
            {preparo.motivos.includes('longo') && <p>Este vídeo passa de 60 minutos: a aula vai demorar mais e custar mais.</p>}
            {preparo.motivos.includes('sem-tempos') && <p>Sem os tempos, o material aparece só na revisão.</p>}
            {preparo.motivos.includes('ilegivel') && (
              <p>
                Já existe uma aula guardada deste vídeo que não conseguimos ler. Preparar de novo usa a sua conta de IA outra vez; a
                antiga fica guardada à parte.
              </p>
            )}
            <AvisoDoGasto estado={gasto.estado} />
            <div className="botoes">
              <button type="button" className="principal" disabled={ocupado} aria-busy={ocupado} onKeyDown={segurar} onClick={aoPagar(() => void gerar())}>
                Preparar mesmo assim
              </button>
              {cancelarPreparo}
            </div>
            {avisoDoClique}
          </>
        )}

        {preparo.fase === 'falhou' && (
          <>
            <h1>
              Não deu <em>desta vez</em>
            </h1>
            <p className="erro-do-campo" role="alert">
              {preparo.erro === 'limite' ? avisos.limiteDaAula : FALHAS[preparo.erro]}
            </p>
            <Custo valor={preparo.custoMinimo} peloMenos />
            {preparo.refazendo && <p>A aula atual continua como estava.</p>}
            {preparo.erro === 'limite' && <PlanoChatGPT limite />}
            <AvisoDoGasto estado={gasto.estado} refazendo={preparo.refazendo} />
            <div className="botoes">
              <button type="button" className="principal" disabled={ocupado} aria-busy={ocupado} onKeyDown={segurar} onClick={aoPagar(tentarDeNovo)}>
                Tentar de novo
              </button>
              {(preparo.erro === 'sem-acesso' || preparo.erro === 'sem-conexao') && (
                <a className="secundario" href={`/conectar?voltar=${encodeURIComponent(`/preparar/${id}${busca}`)}`}>
                  Conectar IA
                </a>
              )}
              {cancelarPreparo}
            </div>
            {avisoDoClique}
          </>
        )}

        {preparo.fase === 'pronta' && (
          <>
            <h1>
              Aula <em>pronta</em>
            </h1>
            {preparo.aula.cenas.length > 0 ? (
              <Assunto area={preparo.aula.materia} />
            ) : (
              <p>Não encontramos um assunto para ensinar neste vídeo.</p>
            )}
            {preparo.guardada ? (
              <p className="custo">Esta aula já estava guardada no hub: sem custo.</p>
            ) : (
              preparo.custo !== null && <p className="custo">Custo estimado desta aula: US$ {preparo.custo.toFixed(2).replace('.', ',')}</p>
            )}
            {preparo.semArtigos && preparo.aula.cenas.length > 0 && (
              <p>Não conseguimos artigos de apoio desta vez: a aula foi preparada sem eles.</p>
            )}
            {preparo.removido && <p>O vídeo foi removido em outra aba durante a preparação: a aula foi guardada como nova.</p>}
            {!preparo.guardou && (
              <p className="erro-do-campo" role="alert">
                Não deu para guardar neste navegador. A aula vale só enquanto esta aba estiver aberta.
              </p>
            )}
            <div className="botoes">
              <button type="button" className="principal" onClick={() => assistir(id, escolhas.t)}>
                {preparo.aula.cenas.length > 0 ? 'Assistir agora' : 'Assistir ao vídeo'}
              </button>
            </div>
          </>
        )}
      </div>
    </Moldura>
  )
}
