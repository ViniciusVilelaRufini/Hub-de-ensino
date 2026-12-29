// Assistir: o player do YouTube e, ao lado, os painéis que seguem o tempo dele.
import { SeletorDeTema } from '../partes/SeletorDeTema'
import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import { videoPronto } from '../../shared/aulaPronta'
import type { Aula, Nivel } from '../../shared/tipos'
import { aulaEmMemoria } from '../aulasDaAba'
import { guardados, type Guardado, type Momento } from '../guardados'
import { hojeLocal, memoria } from '../memoria'
import { registroDoVideo } from '../registroPronto'
import { capa } from '../partes/CartaoDeVideo'
import { navegar } from '../rota'
import { Assunto } from '../partes/Assunto'
import { Controles } from '../partes/Controles'
import { Escolha } from '../partes/Escolha'
import { Paineis, PainelResumo } from '../partes/Paineis'
import { Player, type ControlePlayer, type PropsDoPlayer } from '../partes/Player'
import { rodape } from '../partes/rodape'
import { TirarDuvida } from '../partes/TirarDuvida'
import { usePaineis } from '../partes/usePaineis'
import { useSegundaJanela } from '../partes/useSegundaJanela'
import { Momentos } from './Momentos'
import { AVISO_DE_REMOVIDO, useGravacao } from './useGravacao'

const ERROS: Record<number, string> = {
  0: 'O player do YouTube não carregou. Confira a internet ou algum bloqueador e tente de novo.',
  2: 'O YouTube não conseguiu tocar este vídeo. Tente de novo ou escolha outro vídeo.',
  5: 'O YouTube não conseguiu tocar este vídeo. Tente de novo ou escolha outro vídeo.',
  100: 'Este vídeo está indisponível: foi removido ou é privado. Escolha outro vídeo.',
  101: 'O dono não deixa tocar o vídeo fora do YouTube. Assista no YouTube ou escolha outro vídeo.',
  150: 'O dono não deixa tocar o vídeo fora do YouTube. Assista no YouTube ou escolha outro vídeo.',
  153: 'O YouTube não informou de onde o player está sendo aberto. Abra o hub pelo endereço local, em um navegador que envie o endereço de origem, e tente de novo.',
}

/** Um resumo curto da aula, para saber se ela mudou. */
function versaoDe(aula: Aula): string {
  let n = 0
  for (const c of JSON.stringify(aula)) n = (n * 31 + c.charCodeAt(0)) | 0
  return String(n)
}

export function Assistir({ videoId, busca, Player: Tocador = Player }: { videoId: string; busca: string; Player?: ComponentType<PropsDoPlayer> }) {
  const [registro] = useState(() => registroDoVideo(videoId))
  if (registro) return <Sessao registro={registro} busca={busca} Tocador={Tocador} />
  return (
    <main className="nao-encontrada">
      <h1>Este vídeo ainda não tem aula</h1>
      <a href="/">Voltar ao início</a>
      <SeletorDeTema />
    </main>
  )
}

/** `?t=` manda; senão, de onde parou; vídeo que chegou ao fim recomeça. */
function pontoDePartida(registro: Guardado, busca: string): number {
  const pedido = new URLSearchParams(busca).get('t')
  const segundos = pedido?.trim() ? Number(pedido) : NaN
  if (Number.isFinite(segundos) && segundos >= 0) return segundos
  const { parouEm, terminou, legenda } = registro
  return terminou && parouEm >= (legenda.duracao ?? Infinity) - 5 ? 0 : parouEm
}

function Sessao({ registro, busca, Tocador }: { registro: Guardado; busca: string; Tocador: ComponentType<PropsDoPlayer> }) {
  const { aula, legenda } = registro
  const [partida] = useState(() => pontoDePartida(registro, busca))
  const [t, setT] = useState(partida)
  const [estado, setEstado] = useState<'parado' | 'tocando' | 'pausado' | 'fim'>('parado')
  const [nivel, setNivel] = useState<Nivel>(registro.nivel)
  const [momento, setMomento] = useState(registro.momento)
  const [terminou, setTerminou] = useState(registro.terminou)
  const [momentos, setMomentos] = useState<Momento[]>(registro.momentos)
  const [novoId, setNovoId] = useState<string | null>(null)
  const [erro, setErro] = useState<number | null>(null)
  const [tentativa, setTentativa] = useState(0)
  /** Só depois que o vídeo começa (ou que mandamos ir a um ponto) o tempo dele vale. */
  const [iniciado, setIniciado] = useState(false)
  const controle = useRef<ControlePlayer | null>(null)
  /** Ponto pedido antes de o player ficar pronto. */
  const pendente = useRef<number | null>(null)
  const [duracaoDoPlayer, setDuracaoDoPlayer] = useState(0)

  const duracao = duracaoDoPlayer || legenda.duracao || Math.max(1, ...aula.cenas.map((c) => c.fim ?? 0))
  const tocando = estado === 'tocando'
  const paineis = usePaineis(aula, t, nivel, tocando)
  const [semCartoes, setSemCartoes] = useState(false)
  const { falhou: falhouAoGravar, removido, foiApagado } = useGravacao(registro, { nivel, momento, terminou, momentos, ...(iniciado ? { parouEm: t } : {}) })

  // Depois de gravar: a revisão lê o que ficou guardado.
  useEffect(() => {
    // Quem está escrevendo uma anotação não é levado embora; o link da revisão continua na tela.
    const escrevendo = document.activeElement?.matches('textarea, input[type="text"], input:not([type])')
    // Nem quem fixou um desenho para explorar, daqui ou da segunda janela. Vale o instante do fim: soltar depois não leva.
    const explorando = paineis.presa && momento === 'ao-vivo'
    if (estado === 'fim' && !escrevendo && !explorando) navegar(`/revisao/${legenda.videoId}`)
  }, [estado, legenda.videoId])

  const ultimo = useRef(t)
  const ler = useRef(() => {})
  ler.current = () => {
    const agora = controle.current?.tempo()
    if (agora === undefined || !Number.isFinite(agora)) return
    const passo = agora - ultimo.current
    // Um pulo feito nos controles do próprio YouTube.
    if (passo < -0.5 || passo > 1.5) paineis.saltar(agora)
    ultimo.current = agora
    setT(agora)
    setDuracaoDoPlayer(controle.current!.duracao() || 0)
  }
  useEffect(() => {
    if (!iniciado) return
    const id = setInterval(() => ler.current(), 250)
    return () => clearInterval(id)
  }, [iniciado])

  const irPara = (para: number) => {
    if (controle.current) controle.current.irPara(para)
    else pendente.current = para
    ultimo.current = para
    setT(para)
    paineis.saltar(para)
    setIniciado(controle.current !== null)
    setEstado((e) => (e === 'fim' ? 'pausado' : e))
  }
  const alternar = () => (tocando ? controle.current?.pausar() : controle.current?.tocar())

  const alternarAtual = useRef(alternar)
  alternarAtual.current = alternar
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.target instanceof Element && e.target.closest('button, input, textarea, select, a, summary, [contenteditable]')) return
      e.preventDefault()
      alternarAtual.current()
    }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [])

  const temCenasNoTempo = aula.cenas.some((c) => c.inicio !== null)
  const versaoDaAula = useMemo(() => versaoDe(aula), [aula])
  // A outra janela lê a aula do navegador: sem ela guardada, não há o que mostrar lá.
  const guardadaNoNavegador = useMemo(
    () => legenda.videoId === videoPronto.id || guardados.ler(legenda.videoId) !== null,
    // Gravar falhar ou o registro ser removido muda a resposta.
    [legenda.videoId, falhouAoGravar, removido],
  )
  const aulaGuardada = !aulaEmMemoria(legenda.videoId) && guardadaNoNavegador
  const segunda = useSegundaJanela(
    legenda.videoId,
    { t, nivel, fixadaId: paineis.fixadaId, tocando, aoVivo: momento === 'ao-vivo', aula: versaoDaAula },
    (c) => {
      if (c.tipo === 'fixar') paineis.fixarEm(c.cenaId)
      if (c.tipo === 'nivel') {
        setNivel(c.nivel)
        paineis.saltar(t, c.nivel)
      }
    },
  )

  const salvarMomento = () => {
    const id = crypto.randomUUID()
    const cenaId = paineis.situacao.cena?.id ?? null
    setMomentos((m) => [...m, { id, t, cenaId, nota: '', criadoEm: new Date().toISOString() }])
    setNovoId(id)
  }

  const semCenas = aula.cenas.length === 0
  const semTempos = !semCenas && aula.cenas.every((c) => c.inicio === null)
  const avisoDoResumo = semCenas
    ? 'Não há o que acompanhar neste vídeo: a aula não tem cenas. Abaixo, o resumo.'
    : semTempos
      ? 'Esta aula não tem tempos: os painéis não acompanham o vídeo. Abaixo, o resumo e o mapa completo.'
      : undefined
  const aoVivo = momento === 'ao-vivo'
  const status = semCenas
      ? 'Este vídeo não tem cenas para acompanhar.'
      : !aoVivo
      ? 'Só o vídeo por enquanto. Tudo fica guardado para o final.'
      : semTempos
        ? 'Vídeo sem cenas marcadas no tempo.'
        : paineis.situacao.cena
          ? `Cena ${paineis.situacao.indice + 1} de ${paineis.cenas.length}: ${paineis.situacao.cena.titulo[nivel]}`
          : 'Aguardando o primeiro assunto.'

  return (
    <div className={`tela assistir${segunda.separados ? ' separado' : ''}`}>
      <header className="topo">
        <div className="marca-e-tema">
          <a className="marca" href="/">
            <span aria-hidden="true" />
            Hub de ensino
          </a>
          <SeletorDeTema />
        </div>
        <h1 title={legenda.titulo}>{legenda.titulo}</h1>
        <Assunto area={aula.materia} />
        <Escolha<Nivel>
          rotulo="Nível"
          opcoes={[['curioso', 'Curioso'], ['estudante', 'Estudante']]}
          valor={nivel}
          aoEscolher={(n) => {
            setNivel(n)
            paineis.saltar(t, n)
          }}
        />
        <Escolha<Guardado['momento']>
          rotulo="Quando aprender"
          opcoes={[['ao-vivo', 'Ao vivo'], ['no-final', 'No final']]}
          valor={momento}
          aoEscolher={(m) => {
            setMomento(m)
            paineis.saltar(t)
          }}
        />
      </header>

      <main>
        <div className="coluna-palco">
          {segunda.separados && (
            <p className="paineis-fora" role="status">
              <strong>Os painéis estão na outra janela.</strong> Eles seguem este vídeo.
            </p>
          )}
          <section className="palco" aria-label="Vídeo">
            {/* Atrás do player: é onde a capa pousa, e aparece só enquanto ele carrega. */}
            <img className="capa-do-palco" data-voo={legenda.videoId} src={capa(legenda.videoId)} alt="" />
            {erro === null ? (
              <Tocador
                key={tentativa}
                videoId={legenda.videoId}
                inicio={t}
                aoPronto={(c) => {
                  controle.current = c
                  if (pendente.current === null) return
                  c.irPara(pendente.current)
                  pendente.current = null
                  setIniciado(true)
                }}
                aoEstado={(e) => {
                  setEstado(e)
                  setIniciado(true)
                  if (e === 'fim') {
                    setTerminou(true)
                    if (!foiApagado()) setSemCartoes(!memoria.incluir(legenda.videoId, aula, nivel, hojeLocal()))
                    setT(duracao)
                    ultimo.current = duracao
                  }
                }}
                aoErro={(codigo) => {
                  controle.current = null
                  setIniciado(false)
                  setEstado('parado')
                  setErro(codigo)
                }}
              />
            ) : (
              <div className="falha-do-video" role="alert">
                <p>{ERROS[erro] ?? ERROS[5]}</p>
                <p>
                  <button
                    type="button"
                    className="botao-leve"
                    onClick={() => {
                      setErro(null)
                      setTentativa((n) => n + 1)
                    }}
                  >
                    Tentar de novo
                  </button>
                  <a href={`https://www.youtube.com/watch?v=${legenda.videoId}`} target="_blank" rel="noreferrer">
                    Abrir no YouTube
                  </a>
                </p>
              </div>
            )}
            <Controles
              tocando={tocando}
              t={t}
              duracao={duracao}
              cenas={paineis.cenas}
              nivel={nivel}
              indice={paineis.situacao.indice}
              aoTocar={alternar}
              aoIr={irPara}
            >
              <span aria-live="polite">{status}</span>
              <span className="acoes">
                <button type="button" className="botao-leve" onClick={salvarMomento}>
                  Salvar momento
                </button>
                {temCenasNoTempo && (segunda.separados || (aoVivo && aulaGuardada)) && (
                  <button type="button" className="botao-leve" onClick={segunda.separados ? segunda.juntar : segunda.abrir}>
                    {segunda.separados ? 'Juntar os painéis' : 'Abrir painéis em outra janela'}
                  </button>
                )}
                <a className="botao-leve" href={`/revisao/${legenda.videoId}`}>
                  Resumo e mapa completo
                </a>
              </span>
            </Controles>
          </section>
          {segunda.bloqueada && !segunda.separados && (
            <p className="alerta-de-gravacao" role="alert">
              O navegador bloqueou a janela. Permita janelas deste site e tente de novo; os painéis continuam aqui.
            </p>
          )}
          <TirarDuvida
            videoId={legenda.videoId}
            legenda={legenda}
            t={t}
            aula={aula}
            temTempos={!semTempos && !semCenas}
            cenaId={paineis.situacao.cena?.id ?? null}
            nivel={nivel}
            video={{
              pausar: () => {
                if (!tocando) return false
                controle.current?.pausar()
                return true
              },
              retomar: () => controle.current?.tocar(),
              irPara,
            }}
          />
          {(removido || falhouAoGravar || semCartoes) && (
            <p className="alerta-de-gravacao" role="alert">
              {removido
                ? AVISO_DE_REMOVIDO
                : `Não deu para guardar neste navegador. O ponto do vídeo, os momentos${semCartoes ? ' e os cartões' : ''} podem se perder ao sair.`}
            </p>
          )}
          <Momentos
            momentos={momentos}
            aula={aula}
            nivel={nivel}
            novoId={novoId}
            aoIr={irPara}
            aoAnotar={(id, nota) => setMomentos((ms) => ms.map((m) => (m.id === id ? { ...m, nota } : m)))}
            aoApagar={(id) => {
              setMomentos((ms) => ms.filter((m) => m.id !== id))
              if (id === novoId) setNovoId(null)
            }}
          />
          <footer>
            {legenda.videoId === videoPronto.id && (
              <p>
                Vídeo: {videoPronto.titulo}, do canal {videoPronto.canal}.
              </p>
            )}
            <p>{rodape(aula)}</p>
          </footer>
        </div>

        {semTempos || semCenas ? (
          <PainelResumo aula={aula} nivel={nivel} aviso={avisoDoResumo} />
        ) : (
          aoVivo && !segunda.separados && <Paineis paineis={paineis} aula={aula} nivel={nivel} t={t} />
        )}
      </main>
    </div>
  )
}
