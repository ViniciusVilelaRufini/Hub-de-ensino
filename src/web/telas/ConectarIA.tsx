// Conectar IA: o login deste computador ou uma chave de API. A chave vai direto
// do campo para o servidor local, sem passar pelo estado do React nem pelo navegador.
import logoDoChatGPT from '../partes/chatgpt-logo-white.svg'
import { useAvisos } from '../avisos'
import { Cabecalho } from '../partes/Cabecalho'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { Conexao, ErroIA, Provedor } from '../../shared/tipos'
import { lerConexoes, mudarConexao, testarConexao, lerChaveYoutube, mudarChaveYoutube, lerChatGPT, comecarChatGPT, cancelarChatGPT, type EstadoDoChatGPT, lerAvisoDasConexoes, lerComandoDoLogin } from '../api'
import { PlanoChatGPT } from '../partes/PlanoChatGPT'
import { navegar } from '../rota'
import { comecar } from './comecar'
import { SEM_SERVIDOR } from './mensagens'

const FALHAS_DO_TESTE: Record<ErroIA, string> = {
  'sem-acesso': 'O provedor recusou a chave. Confira se ela foi copiada inteira e se ainda vale.',
  'sem-credito': 'A conta está sem crédito. Adicione crédito no site do provedor e teste de novo.',
  limite: 'O provedor limitou os pedidos por agora. Espere um pouco e teste de novo.',
  recusada: 'O provedor recusou o teste.',
  indisponivel: 'O provedor não respondeu. Confira a internet e teste de novo.',
  'resposta-invalida': 'O provedor respondeu de um jeito inesperado. Teste de novo.',
  restrito: 'O ChatGPT não permitiu o uso do plano daqui: pode ser a região ou uma regra da conta. Você ainda pode usar uma chave de API.',
  'plano-indisponivel': 'O uso do plano não está disponível para esta conta do ChatGPT. Você ainda pode usar uma chave de API.',
}
const FALHA_DESCONHECIDA = 'O teste não passou. Tente de novo.'
const loginSemAcesso = (comando: string) => `O login deste computador não deu acesso. Rode “${comando}” no seu terminal de novo e teste.`

type Resultado = { ok: true } | { ok: false; mensagem: string }
/** Onde a conexão aparece na tela. */
type Lugar = 'login' | 'chatgpt' | Provedor

const lugarDe = (c: Conexao): Lugar => (c.modo === 'login' ? (c.provedor === 'claude' ? 'login' : 'chatgpt') : c.provedor)

/** Só o próprio hub é destino de volta. */
function destinoDeVolta(busca: string) {
  const voltar = new URLSearchParams(busca).get('voltar') ?? ''
  if (voltar.startsWith('/pesquisar?')) return { pergunta: voltar }
  const partes = /^\/preparar\/([A-Za-z0-9_-]{11})\?(.*)$/.exec(voltar)
  if (!partes) return null
  const p = new URLSearchParams(partes[2])
  // Quem ia refazer volta à confirmação, onde decide: nada muda no que está guardado.
  if (p.has('refazer')) return { refazer: voltar }
  const t = p.get('t')?.trim() ? Number(p.get('t')) : NaN
  return {
    id: partes[1]!,
    escolhas: {
      nivel: p.get('nivel') === 'estudante' ? ('estudante' as const) : ('curioso' as const),
      momento: p.get('momento') === 'no-final' ? ('no-final' as const) : ('ao-vivo' as const),
      t: Number.isFinite(t) && t >= 0 ? t : null,
    },
  }
}

export function ConectarIA({ busca }: { busca: string }) {
  const avisos = useAvisos()
  const [conexoes, setConexoes] = useState<Conexao[] | null>(null)
  const [semServidor, setSemServidor] = useState(false)
  const [resultados, setResultados] = useState<Partial<Record<Lugar, Resultado>>>({})
  const [ocupado, setOcupado] = useState(false)
  const [volta] = useState(() => destinoDeVolta(busca))
  const [voltando, setVoltando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  /** O mesmo na tela e na mensagem de falha. */
  const [comando, setComando] = useState('ant auth login')
  const [avisoDoArquivo, setAvisoDoArquivo] = useState<string | null>(null)
  useEffect(() => {
    lerComandoDoLogin().then(setComando, () => {})
    lerAvisoDasConexoes().then(setAvisoDoArquivo, () => {})
  }, [])

  const chatgpt = useChatGPT(() => lerConexoes().then(setConexoes, () => setSemServidor(true)))
  const carregar = () => {
    setSemServidor(false)
    lerConexoes().then(setConexoes, () => setSemServidor(true))
  }
  useEffect(carregar, [])

  const anotar = (lugar: Lugar, r?: Resultado) => setResultados((tudo) => ({ ...tudo, [lugar]: r }))

  async function fazer(tarefa: () => Promise<void>) {
    setOcupado(true)
    setSemServidor(false)
    try {
      await tarefa()
    } catch {
      setSemServidor(true)
    }
    setOcupado(false)
  }

  async function mudar(lugar: Lugar, ...pedido: Parameters<typeof mudarConexao>) {
    const r = await mudarConexao(...pedido)
    if (r.ok) {
      setConexoes(r.valor)
      if (pedido[0] === 'remover' && pedido[1].provedor === 'openai') await chatgpt.ler()
      setAviso(r.aviso ?? null)
      // Login e chave do Claude ocupam a mesma conexão: o resultado de um não vale para o outro.
      if (pedido[0] === 'chave' || pedido[0] === 'login')
        setResultados((tudo) => (pedido[1].provedor === 'claude' ? { ...tudo, claude: undefined, login: undefined } : { ...tudo, openai: undefined }))
      else anotar(lugar)
    } else anotar(lugar, { ok: false, mensagem: r.mensagem ?? 'Não deu para fazer essa mudança.' })
    return r.ok
  }

  async function testar(lugar: Lugar, provedor: Provedor) {
    anotar(lugar)
    const r = await testarConexao(provedor)
    anotar(
      lugar,
      r.ok ? { ok: true } : { ok: false, mensagem: lugar === 'login' && r.erro === 'sem-acesso' ? loginSemAcesso(comando) : (FALHAS_DO_TESTE[r.erro] ?? FALHA_DESCONHECIDA) },
    )
  }

  const ativa = conexoes?.find((c) => c.ativa)
  // O login do computador só vale depois de passar no teste; a chave, assim que é guardada; o do
  // ChatGPT, enquanto houver tokens.
  const prontaParaUsar =
    ativa && (ativa.modo === 'chave' || (ativa.provedor === 'openai' ? chatgpt.estado?.conectada : resultados.login?.ok))

  const cartao = (lugar: Lugar, titulo: string, corpo: ReactNode) => {
    const conexao = conexoes?.find((c) => lugarDe(c) === lugar)
    const r = resultados[lugar]
    return (
      <section className="cartao-de-conexao surge" aria-labelledby={`conexao-${lugar}`}>
        <h2 id={`conexao-${lugar}`}>{titulo}</h2>
        {corpo}
        {conexao?.chaveNoAmbiente && (
          <p>
            Há uma chave de API nas variáveis deste computador (ANTHROPIC_API_KEY ou ANTHROPIC_AUTH_TOKEN): o uso vai para a conta
            dessa chave.
          </p>
        )}
        {conexao && (
          <div className="conexao-guardada">
            <p>
              {conexao.modo === 'chave'
                ? `Chave guardada, termina em ${conexao.final}`
                : lugar === 'chatgpt'
                  ? 'Entrada feita com o ChatGPT'
                  : r?.ok
                    ? 'Login escolhido'
                    : 'Login escolhido, ainda não testado'}
              {conexao.ativa ? ' · em uso' : ''}
            </p>
            <div className="botoes">
              <button type="button" className="botao-leve" disabled={ocupado} onClick={() => fazer(() => testar(lugar, conexao.provedor))}>
                Testar
              </button>
              {!conexao.ativa && (
                <button type="button" className="botao-leve" disabled={ocupado} onClick={() => fazer(async () => void (await mudar(lugar, 'ativar', { provedor: conexao.provedor })))}>
                  Usar esta
                </button>
              )}
              <EmDoisPassos
                className="botao-leve"
                confirmacao={lugar === 'chatgpt' ? 'Confirmar saída' : 'Confirmar remoção'}
                ocupado={ocupado}
                aoConfirmar={() => fazer(async () => void (await mudar(lugar, 'remover', { provedor: conexao.provedor })))}
              >
                {lugar === 'chatgpt' ? 'Sair' : 'Remover'}
              </EmDoisPassos>
            </div>
          </div>
        )}
        {r &&
          (r.ok ? (
            <p className="teste-certo" role="status">
              Funcionando: o teste passou.
            </p>
          ) : (
            <p className="erro-do-campo" role="alert">
              {r.mensagem}
            </p>
          ))}
      </section>
    )
  }

  const campoDeChave = (provedor: Provedor, site: string, endereco: string) => (
    <FormDaChave
      provedor={provedor}
      site={site}
      endereco={endereco}
      ocupado={ocupado}
      aoSalvar={async (chave) => {
        let salvou = false
        await fazer(async () => void (salvou = await mudar(provedor, 'chave', { provedor, chave })))
        return salvou
      }}
    />
  )

  const apagaChaveDaOpenAI = conexoes?.some((c) => c.provedor === 'openai' && c.modo === 'chave') ? 'Confirmar: apagar a chave guardada da OpenAI' : null

  return (
    <div className="tela entrada">
      <Cabecalho atual="/conectar">
        <a className="link-do-topo" href="/">
          Voltar ao início
        </a>
      </Cabecalho>
      <main className="conectar">
        <h1>
          Conectar <em>IA</em>
        </h1>
        <p>
          {avisos.conectar} A chave fica guardada em texto simples neste computador, na sua pasta de
          usuário, e é enviada só ao provedor.
        </p>
        {avisoDoArquivo && <p role="alert">{avisoDoArquivo}</p>}
        {semServidor && (
          <div className="erro-do-campo" role="alert">
            <p>{SEM_SERVIDOR}</p>
            <button type="button" className="botao-leve" onClick={carregar}>
              Tentar de novo
            </button>
          </div>
        )}
        {volta && !prontaParaUsar && (
          <p>
            {volta.pergunta
              ? 'Para responder é preciso uma IA conectada. Conecte abaixo e depois você volta à sua pergunta.'
              : 'Para preparar o vídeo escolhido é preciso uma IA conectada. Conecte abaixo e depois você volta a ele.'}
          </p>
        )}
        {volta && prontaParaUsar && (
          <div className="volta-ao-video">
            <p>{volta.pergunta ? avisos.pergunta : avisos.aula}</p>
            {volta.pergunta ? (
              <button type="button" className="principal" onClick={() => navegar(volta.pergunta!)}>
                Voltar à pergunta
              </button>
            ) : volta.refazer ? (
              <button type="button" className="principal" onClick={() => navegar(volta.refazer!)}>
                Voltar para refazer a aula
              </button>
            ) : (
              <button
                type="button"
                className="principal"
                disabled={voltando}
                onClick={async () => {
                  setVoltando(true)
                  setSemServidor((await comecar(volta.id!, volta.escolhas!)) !== null)
                  setVoltando(false)
                }}
              >
                Preparar o vídeo escolhido
              </button>
            )}
          </div>
        )}

        {cartao(
          'login',
          'Login do Claude Console deste computador',
          <>
            <ComandoDoLogin comando={comando} />
            <EmDoisPassos
              className="secundario"
              // Entrar pelo login apaga a chave do Claude guardada: só com a pessoa sabendo.
              confirmacao={conexoes?.some((c) => c.provedor === 'claude' && c.modo === 'chave') ? 'Confirmar: apagar a chave guardada do Claude' : null}
              // Sem saber o que há guardado, não dá para avisar do que seria apagado.
              ocupado={ocupado || conexoes === null}
              aoConfirmar={() =>
                fazer(async () => {
                  if (await mudar('login', 'login', { provedor: 'claude' })) await testar('login', 'claude')
                })
              }
            >
              Usar o login deste computador
            </EmDoisPassos>
          </>,
        )}
        {cartao(
          'chatgpt',
          'Plano do ChatGPT',
          <>
            <p>
              Entre com a sua conta: o uso conta no seu plano do ChatGPT, e a autorização vale para este aplicativo local, neste
              computador.
            </p>
            {chatgpt.estado?.situacao === 'esperando' ? (
              <>
                <p role="status">Esperando você concluir a entrada no navegador…</p>
                {chatgpt.endereco && (
                  <a href={chatgpt.endereco} target="_blank" rel="noopener noreferrer">
                    Abrir a página de entrada
                  </a>
                )}
                <button type="button" className="botao-leve" onClick={() => fazer(chatgpt.cancelar)}>
                  Cancelar
                </button>
              </>
            ) : (
              <EmDoisPassos
                className="continuar-com-chatgpt"
                confirmacao={apagaChaveDaOpenAI}
                ocupado={ocupado || conexoes === null}
                aoConfirmar={() => fazer(() => chatgpt.comecar())}
                data-oai-siwc-button
              >
                {/* Arquivo oficial, sem alteração: developers.openai.com/siwc/website */}
                <img src={logoDoChatGPT} alt="" width={21} height={21} />
                Continuar com ChatGPT
              </EmDoisPassos>
            )}
            {conexoes?.some((c) => lugarDe(c) === 'chatgpt') && chatgpt.estado?.conectada === false && chatgpt.estado.situacao !== 'esperando' && (
              <p className="erro-do-campo" role="alert">
                A entrada com o ChatGPT venceu. Entre de novo.
              </p>
            )}
            {chatgpt.falha && (
              <p className="erro-do-campo" role="alert">
                {chatgpt.falha}
              </p>
            )}
            {chatgpt.estado?.registrada && chatgpt.estado.situacao !== 'esperando' && (
              <EmDoisPassos
                className="botao-leve"
                // A entrada que der certo toma o lugar da chave: só com a pessoa sabendo.
                confirmacao={apagaChaveDaOpenAI}
                ocupado={ocupado || conexoes === null}
                aoConfirmar={() => fazer(() => chatgpt.comecar(true))}
              >
                Usar outra conta
              </EmDoisPassos>
            )}
            {chatgpt.estado?.aviso && <p role="alert">{chatgpt.estado.aviso}</p>}
            {conexoes?.some((c) => lugarDe(c) === 'chatgpt' && c.ativa) && <PlanoChatGPT />}
            {aviso && <p role="status">{aviso}</p>}
          </>,
        )}
        {chatgpt.boasVindas && (
          <BoasVindas aoEntender={chatgpt.entendi} />
        )}
        {cartao('claude', 'Chave da API do Claude', campoDeChave('claude', 'platform.claude.com', 'https://platform.claude.com/'))}
        {cartao('openai', 'Chave da API da OpenAI', campoDeChave('openai', 'platform.openai.com', 'https://platform.openai.com/api-keys'))}
        <ChaveDoYoutube />
      </main>
    </div>
  )
}

const FIM_DA_ENTRADA: Record<string, string> = {
  negado: 'Você não autorizou a entrada no ChatGPT. Nada mudou.',
  'sem-plano': 'A entrada foi feita sem permitir o uso do plano. Tente de novo e permita o uso, se quiser.',
  prazo: 'A entrada passou de 5 minutos. Comece de novo.',
  'outra-conta': 'Essa é uma conta do ChatGPT diferente da registrada neste aplicativo.',
}
const ENTRADA_FALHOU = 'A entrada com o ChatGPT não foi concluída. Tente de novo.'
const JA_AVISADO = 'hub:plano-chatgpt:avisado'

/** A entrada acontece no navegador da pessoa; aqui só se pergunta ao servidor como foi. */
function useChatGPT(aoConectar: () => void) {
  const [estado, setEstado] = useState<EstadoDoChatGPT | null>(null)
  const [endereco, setEndereco] = useState<string | null>(null)
  const [boasVindas, setBoasVindas] = useState(false)
  const conectou = useRef(aoConectar)
  conectou.current = aoConectar

  const ler = () => lerChatGPT().then(setEstado, () => {})
  useEffect(() => void ler(), [])

  const esperando = estado?.situacao === 'esperando'
  useEffect(() => {
    if (!esperando) return
    const id = setInterval(() => {
      lerChatGPT().then((novo) => {
        setEstado(novo)
        if (novo.situacao !== 'conectado') return
        conectou.current()
        if (!localStorage.getItem(JA_AVISADO)) setBoasVindas(true)
      }, () => {})
    }, 1000)
    return () => clearInterval(id)
  }, [esperando])

  return {
    estado,
    endereco,
    boasVindas,
    ler,
    falha: estado && (estado.situacao === 'recusado' || estado.situacao === 'erro') ? (FIM_DA_ENTRADA[estado.motivo ?? ''] ?? ENTRADA_FALHOU) : null,
    async comecar(outraConta = false) {
      // A aba é aberta já no clique; o endereço chega depois.
      const aba = window.open('', '_blank')
      if (aba) aba.opener = null
      try {
        const url = await comecarChatGPT(outraConta)
        setEndereco(url)
        if (aba) aba.location = url
      } catch (erro) {
        aba?.close()
        throw erro
      }
      await ler()
    },
    async cancelar() {
      await cancelarChatGPT()
      await ler()
    },
    entendi() {
      localStorage.setItem(JA_AVISADO, '1')
      setBoasVindas(false)
    },
  }
}

/** Modal de verdade: prende o foco, fecha com Esc e devolve o foco à tela. */
function BoasVindas({ aoEntender }: { aoEntender: () => void }) {
  const caixa = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = caixa.current!
    const antes = document.activeElement
    if (d.showModal) d.showModal()
    else d.setAttribute('open', '')
    return () => {
      d.close?.()
      // O botão de entrar costuma sumir: aí o foco vai para o título.
      queueMicrotask(() => {
        if (antes instanceof HTMLElement && antes !== document.body && antes.isConnected) return antes.focus()
        const titulo = document.querySelector('h1')
        titulo?.setAttribute('tabindex', '-1')
        titulo?.focus()
      })
    }
  }, [])
  return (
    <dialog ref={caixa} className="boas-vindas-do-plano" aria-labelledby="titulo-do-plano" onCancel={aoEntender}>
      <h2 id="titulo-do-plano">Você está usando o seu plano do ChatGPT</h2>
      <p>Os pedidos à IA feitos neste aplicativo passam a contar no seu plano. O uso é acompanhado nas configurações do ChatGPT.</p>
      <button type="button" className="principal" onClick={aoEntender}>
        Entendi
      </button>
    </dialog>
  )
}

/** O comando muda conforme o computador: quem sabe é o servidor. */
function ComandoDoLogin({ comando }: { comando: string }) {
  const [copiado, setCopiado] = useState(false)
  return (
    <>
      <p>
        Rode <code>{comando}</code> no seu próprio terminal e depois escolha usar o login.
      </p>
      <button type="button" className="botao-leve" onClick={() => navigator.clipboard.writeText(comando).then(() => setCopiado(true), () => {})}>
        Copiar o comando
      </button>
      {copiado && <p role="status">Copiado.</p>}
    </>
  )
}

/** Botão que pede um segundo clique quando há o que perder. */
function EmDoisPassos(props: {
  className: string
  /** Texto do segundo clique; nulo quando um só basta. */
  confirmacao: string | null
  ocupado: boolean
  aoConfirmar: () => void
  children: ReactNode
  'data-oai-siwc-button'?: boolean
}) {
  const [confirmando, setConfirmando] = useState(false)
  const pedindo = confirmando && props.confirmacao !== null
  return (
    <button
      type="button"
      className={pedindo ? `${props.className} perigo` : props.className}
      disabled={props.ocupado}
      data-oai-siwc-button={props['data-oai-siwc-button'] || undefined}
      onClick={() => {
        const direto = props.confirmacao === null || confirmando
        setConfirmando(!direto)
        if (direto) props.aoConfirmar()
      }}
      onBlur={() => setConfirmando(false)}
    >
      {pedindo ? props.confirmacao : props.children}
    </button>
  )
}

function FormDaChave(props: {
  provedor: Provedor
  site: string
  endereco: string
  ocupado: boolean
  aoSalvar: (chave: string) => Promise<boolean>
}) {
  const campo = useRef<HTMLInputElement>(null)
  const id = `chave-${props.provedor}`
  const salvar = async (e: FormEvent) => {
    e.preventDefault()
    if (await props.aoSalvar(campo.current!.value)) campo.current!.value = ''
  }
  return (
    <>
      <ol className="passos-da-chave">
        <li>
          Entre em{' '}
          <a href={props.endereco} target="_blank" rel="noopener noreferrer">
            {props.site}
          </a>
          .
        </li>
        <li>Crie uma chave de API e copie.</li>
        <li>Cole aqui e salve. Depois use “Testar”.</li>
      </ol>
      <form onSubmit={salvar}>
        <label htmlFor={id}>Chave</label>
        <div>
          <input ref={campo} id={id} type="password" autoComplete="new-password" spellCheck={false} />
          <button type="submit" className="principal" disabled={props.ocupado}>
            Salvar
          </button>
        </div>
      </form>
    </>
  )
}

/** A chave da busca de vídeos: não é uma IA e não é obrigatória. */
function ChaveDoYoutube() {
  const [final, setFinal] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  useEffect(() => {
    lerChaveYoutube().then((c) => setFinal(c.final), () => {})
  }, [])

  const mudar = async (chave: string | null) => {
    setOcupado(true)
    setErro(null)
    try {
      const r = await mudarChaveYoutube(chave)
      if (r.ok) {
        setFinal(r.valor.final)
        if (campo.current) campo.current.value = ''
      } else setErro(r.mensagem ?? 'Não deu para fazer essa mudança.')
    } catch {
      setErro(SEM_SERVIDOR)
    }
    setOcupado(false)
  }

  return (
    <section className="cartao-de-conexao surge" aria-labelledby="conexao-youtube">
      <h2 id="conexao-youtube">Busca de vídeos no YouTube</h2>
      <p>
        Opcional e gratuita: com uma chave da YouTube Data API, a pesquisa mostra os vídeos aqui (cota padrão de 100 buscas por dia). Sem
        ela, o resto funciona igual.
      </p>
      <ol className="passos-da-chave">
        <li>
          Entre em{' '}
          <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener noreferrer">
            console.cloud.google.com
          </a>{' '}
          e ative a “YouTube Data API v3”.
        </li>
        <li>Crie uma chave de API e copie.</li>
        <li>Cole aqui e salve.</li>
      </ol>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void mudar(campo.current!.value)
        }}
      >
        <label htmlFor="chave-youtube">Chave do YouTube</label>
        <div>
          <input ref={campo} id="chave-youtube" type="password" autoComplete="new-password" spellCheck={false} />
          <button type="submit" className="principal" disabled={ocupado}>
            Salvar
          </button>
        </div>
      </form>
      {final && (
        <div className="conexao-guardada">
          <p>Chave guardada, termina em {final}</p>
          <div className="botoes">
            <EmDoisPassos className="botao-leve" confirmacao="Confirmar remoção" ocupado={ocupado} aoConfirmar={() => void mudar(null)}>
              Remover
            </EmDoisPassos>
          </div>
        </div>
      )}
      {erro && (
        <p className="erro-do-campo" role="alert">
          {erro}
        </p>
      )}
    </section>
  )
}
