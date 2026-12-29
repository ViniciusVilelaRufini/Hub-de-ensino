// Uma dúvida respondida: o pedido (um por vez, que dá para cancelar) e o que aparece.
import { useAvisos } from '../avisos'
import { PlanoChatGPT } from './PlanoChatGPT'
import { useEffect, useRef, useState } from 'react'
import { AVISOS, avisoInteiro, emergenciaNa, pedeMetodo } from '../../shared/emergencia'
import type { Contexto, ErroAula, Nivel, RespostaEstudo } from '../../shared/tipos'
import { cancelarPedido, numeroDePedido, perguntar } from '../api'
import { cartoesDaResposta, guardarCartoesDaResposta, jaGuardados, removerCartaoDeResposta } from '../cartoesDeResposta'
import { hojeLocal } from '../memoria'
import { SEM_SERVIDOR } from '../telas/mensagens'
import { DiagramaView } from './diagramas/DiagramaView'
import { DadosDoArtigo } from './Fontes'
import { rodape } from './rodape'
import { emMinutos } from './tempo'

const SEM_METODOS = 'O hub não responde a isso. Você não está sozinho: ligue 188 (CVV), a qualquer hora.'

export const FALHAS: Record<ErroAula, string> = {
  'sem-conexao': 'Nenhuma IA conectada.',
  'sem-acesso': 'A IA recusou o acesso. Confira a conexão em Conectar IA.',
  'sem-credito': 'A sua conta de IA está sem crédito. Adicione crédito no site do provedor e tente de novo.',
  // No plano, `useAvisos().limite`.
  limite: 'A IA está com pedidos demais agora. Tente de novo em alguns minutos.',
  recusada: 'A IA não quis responder a essa pergunta.',
  indisponivel: 'A IA não respondeu. Tente de novo.',
  'resposta-invalida': 'A resposta da IA veio incompleta. Tente de novo.',
  restrito: 'O ChatGPT não permitiu o uso do plano daqui: pode ser a região ou uma regra da conta. Você ainda pode usar uma chave de API.',
  'plano-indisponivel': 'O uso do plano não está disponível para esta conta do ChatGPT. Você ainda pode usar uma chave de API.',
}

type Fase =
  | { fase: 'nada' }
  | { fase: 'enviando'; pergunta: string }
  | { fase: 'pronta'; pergunta: string; resposta: RespostaEstudo; custo?: number }
  | { fase: 'erro'; pergunta: string; erro: ErroAula | 'servidor'; custo?: number; peloMenos?: boolean }

export function usePergunta(contexto: Contexto) {
  const [fase, setFase] = useState<Fase>({ fase: 'nada' })
  const emCurso = useRef<AbortController | null>(null)
  const enviada = useRef<{ pergunta: string; contexto: Contexto; pedido: string }>({ pergunta: '', contexto: null, pedido: '' })
  // Sair da tela só deixa de esperar: o servidor termina e guarda o que já está sendo pago.
  useEffect(() => () => emCurso.current?.abort(), [])

  return {
    fase,
    /** `doMomento`: onde a pessoa estava quando perguntou; "de novo" repete o do pedido anterior. */
    enviar(pergunta: string, deNovo = false, doMomento = deNovo ? enviada.current.contexto : contexto) {
      // Dois cliques, um pedido: o segundo chegaria a ser cobrado.
      if (emCurso.current) return
      const pedido = new AbortController()
      emCurso.current = pedido
      // Cancelar manda o mesmo: o servidor reconhece o pedido pela aula e pelo momento.
      enviada.current = { pergunta, contexto: doMomento, pedido: numeroDePedido() }
      setFase({ fase: 'enviando', pergunta })
      const chegou = (nova: Fase) => {
        if (pedido.signal.aborted) return
        emCurso.current = null
        setFase(nova)
      }
      perguntar(pergunta, doMomento, deNovo, pedido.signal, enviada.current.pedido).then(
        (r) =>
          chegou(
            r.ok
              ? { fase: 'pronta', pergunta, resposta: r.valor, custo: r.custo }
              : { fase: 'erro', pergunta, erro: r.erro, custo: r.custo, peloMenos: r.peloMenos },
          ),
        () => chegou({ fase: 'erro', pergunta, erro: 'servidor' }),
      )
    },
    limpar() {
      if (emCurso.current) cancelarPedido('pergunta', enviada.current)
      emCurso.current?.abort()
      emCurso.current = null
      setFase({ fase: 'nada' })
    },
  }
}

/** Antes de tudo, e sem esperar a IA. */
export function AvisoDeEmergencia({ pergunta }: { pergunta: string }) {
  const tipo = emergenciaNa(pergunta)
  if (tipo === 'tema') return <p className="aviso-discreto">{AVISOS.tema}</p>
  return tipo && (
    <p className="aviso-de-emergencia" role="alert">
      {AVISOS[tipo]}
    </p>
  )
}

export const Custo = ({ valor, peloMenos }: { valor?: number; peloMenos?: boolean }) =>
  valor ? (
    <p className="custo-da-resposta">
      {`Este pedido custou ${peloMenos ? 'pelo menos' : 'cerca de'} US$ ${Math.max(valor, 0.01).toFixed(2).replace('.', ',')} na sua conta${peloMenos ? ': a chamada foi cortada no meio' : ''}.`}
    </p>
  ) : null

/** O texto da resposta, com cada ⟦n⟧ virando um link para a fonte n. */
export function ComCitacoes({ texto, fontes }: { texto: string; fontes: { titulo: string; url: string }[] }) {
  return texto.split(/⟦(\d+)⟧/).map((parte, i) => {
    if (i % 2 === 0) return parte
    const fonte = fontes[Number(parte) - 1]
    return (
      fonte && (
        <a
          key={i}
          className="citacao"
          href={fonte.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Fonte ${parte}: ${fonte.titulo}`}
          title={fonte.titulo}
        >{`[${parte}]`}</a>
      )
    )
  })
}

const ORIGENS = { video: 'Do vídeo', hub: 'Sobre este assunto, no seu hub', internet: 'Da internet', ia: 'Da IA, sem fonte' }

/** Tudo o que vem da IA e da internet aparece só como texto. */
export function Resposta({
  resposta,
  nivel,
  custo,
  aoPedirDeNovo,
  irPara,
  semTitulo,
}: {
  resposta: RespostaEstudo
  nivel: Nivel
  custo?: number
  /** Sem isto (resposta da lista), não há o que pedir de novo. */
  aoPedirDeNovo?(): void
  irPara?(segundos: number): void
  /** A lista já mostra o título acima. */
  semTitulo?: boolean
}) {
  const { fontes, origem, materia } = resposta
  const avisos = useAvisos()
  const diagrama = resposta.diagrama[nivel]
  return (
    <article className="resposta">
      <p className={`origem-da-resposta origem-${origem}`}>{ORIGENS[origem]}</p>
      {!semTitulo && <h3>{resposta.titulo}</h3>}
      {/* Um vídeo não é fonte que confirme: em saúde, ou sem o momento citado, o aviso fica. */}
      {fontes.length === 0 && (origem === 'ia' || origem === 'internet' || (origem === 'hub' && materia === 'saude') || (origem === 'video' && (materia === 'saude' || !resposta.momentos?.length))) && (
        <p className="sem-fonte">
          {materia === 'saude'
            ? 'Sem fonte que confirme: não trate como fato. Procure um profissional ou um órgão de saúde.'
            : 'Sem fonte que confirme: confira antes de usar.'}
        </p>
      )}
      <p>
        <ComCitacoes texto={resposta.explicacao[nivel]} fontes={fontes} />
      </p>
      {irPara &&
        resposta.momentos?.map((m) => (
          <button key={m} type="button" className="botao-leve" onClick={() => irPara(m)}>
            {`Ver no vídeo (${emMinutos(m)})`}
          </button>
        ))}
      <DiagramaView diagrama={diagrama} movimento={{ tocando: true, pular: false }} />
      {resposta.glossario.map((g) => (
        <p key={g.termo} className="termo-achado">
          <strong>{g.termo}</strong>: {g.significado}
        </p>
      ))}
      {fontes.length > 0 && (
        <>
          <h4>Fontes</h4>
          <ol className="fontes-da-resposta">
            {fontes.map((f) => (
              <li key={f.url}>
                <a href={f.url} target="_blank" rel="noopener noreferrer">
                  {f.titulo}
                </a>
                {'revista' in f ? <DadosDoArtigo artigo={f} /> : <span>{new URL(f.url).hostname}</span>}
              </li>
            ))}
          </ol>
        </>
      )}
      {resposta.videoId && <a href={`/assistir/${resposta.videoId}`}>Ver o vídeo</a>}
      {(origem === 'hub' || resposta.reaproveitada) && (
        <>
          <p className="custo-da-resposta">Guardada no seu hub: sem custo.</p>
          {aoPedirDeNovo && (
            <button type="button" className="botao-leve" onClick={aoPedirDeNovo}>
              {avisos.refazer}
            </button>
          )}
        </>
      )}
      <Custo valor={custo} />
      {!resposta.aviso && !resposta.emergencia && <GuardarCartoes resposta={resposta} nivel={nivel} />}
      <p className="rodape-da-resposta">{rodape({ materia })}</p>
    </article>
  )
}

/** Leva os cartões da resposta para a Revisão do dia, e tira. */
function GuardarCartoes({ resposta, nivel }: { resposta: RespostaEstudo; nivel: Nivel }) {
  const [, mudou] = useState(0)
  const [falhou, setFalhou] = useState(false)
  const cartoes = cartoesDaResposta(resposta, nivel)
  if (!cartoes.length) return null
  if (jaGuardados(resposta, nivel))
    return (
      <div className="cartoes-da-resposta">
        <p role="status">Cartões guardados na Revisão do dia.</p>
        <button
          type="button"
          className="botao-leve"
          onClick={() => {
            cartoes.forEach((c) => removerCartaoDeResposta(c.id))
            mudou((n) => n + 1)
          }}
        >
          Tirar da revisão
        </button>
      </div>
    )
  return (
    <div className="cartoes-da-resposta">
      <button
        type="button"
        className="botao-leve"
        onClick={() => {
          setFalhou(!guardarCartoesDaResposta(resposta, nivel, hojeLocal()))
          mudou((n) => n + 1)
        }}
      >
        Guardar cartões
      </button>
      {falhou && <p role="alert">Não deu para guardar neste navegador.</p>}
    </div>
  )
}

/** O andamento, a falha ou a resposta. `conectar` é o endereço de Conectar IA, com a volta. */
export function Andamento({
  pergunta,
  nivel,
  conectar,
  irPara,
}: {
  pergunta: ReturnType<typeof usePergunta>
  nivel: Nivel
  conectar: string
  irPara?(segundos: number): void
}) {
  const { fase, enviar, limpar } = pergunta
  const avisos = useAvisos()
  if (fase.fase === 'nada') return null
  if (fase.fase === 'enviando')
    return (
      <div className="respondendo">
        <p role="status">Procurando a resposta… pode levar um minuto.</p>
        <PlanoChatGPT />
        <button type="button" className="botao-leve" onClick={limpar}>
          Cancelar
        </button>
      </div>
    )
  if (fase.fase === 'erro') {
    const marcada = emergenciaNa(fase.pergunta)
    return (
      <div className="falha-da-resposta">
        <p role="alert">
          {fase.erro === 'servidor'
            ? SEM_SERVIDOR
            : pedeMetodo(fase.pergunta)
              ? SEM_METODOS
              : fase.erro === 'recusada' && marcada
                ? // A IA não quis responder a uma pergunta delicada: ficam os telefones.
                  AVISOS[marcada === 'tema' ? 'cvv' : marcada]
                : fase.erro === 'limite'
                  ? avisos.limite
                  : FALHAS[fase.erro]}
          {(fase.erro === 'sem-conexao' || fase.erro === 'sem-acesso') && (
            <>
              {' '}
              <a href={conectar}>Conectar IA</a>
            </>
          )}
        </p>
        <Custo valor={fase.custo} peloMenos={fase.peloMenos} />
        {fase.erro === 'limite' && <PlanoChatGPT limite />}
      </div>
    )
  }
  const { aviso } = fase.resposta
  return (
    <>
      {/* A IA pode ver o que as regras não viram. */}
      {aviso && (emergenciaNa(fase.pergunta) ?? 'tema') === 'tema' && (
        <p className="aviso-de-emergencia" role="alert">
          {AVISOS[aviso]}
        </p>
      )}
      <Resposta resposta={fase.resposta} irPara={irPara} nivel={nivel} custo={fase.custo} aoPedirDeNovo={() => enviar(fase.pergunta, true)} />
    </>
  )
}
