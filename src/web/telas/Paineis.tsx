// A segunda janela: só os painéis. Quem toca o vídeo e quem grava é a outra; esta só lê.
import { SeletorDeTema } from '../partes/SeletorDeTema'
import { emMinutos } from '../partes/tempo'
import { useEffect, useRef, useState } from 'react'
import type { Aula, Nivel } from '../../shared/tipos'
import { abrirCanal, type Comando, type Estado } from '../canal'
import { Assunto } from '../partes/Assunto'
import { Escolha } from '../partes/Escolha'
import { Paineis } from '../partes/Paineis'
import { rodape } from '../partes/rodape'
import { usePaineis } from '../partes/usePaineis'
import { registroDoVideo } from '../registroPronto'

/**
 * Escondido, o navegador atrasa os relógios do vídeo, mas entrega as mensagens na hora. Por isso,
 * no silêncio, perguntamos; só depois de tantas perguntas sem resposta a janela dele fechou.
 */
const A_CADA_MS = 500
const SILENCIO_MS = 1000
const SEM_RESPOSTA = 5

export function JanelaDosPaineis({ videoId }: { videoId: string }) {
  const [registro, setRegistro] = useState(() => registroDoVideo(videoId))
  const [sessao] = useState(() => new URLSearchParams(window.location.search).get('s') ?? '')
  const [estado, setEstado] = useState<Estado | null>(null)
  const [fechada, setFechada] = useState(false)
  const canal = useRef<ReturnType<typeof abrirCanal> | null>(null)

  useEffect(() => {
    const c = abrirCanal(videoId, sessao)
    canal.current = c
    let ultimo = Date.now()
    let perguntas = 0
    let versao: string | undefined
    c.aoAdeus(() => setFechada(true))
    c.aoEstado((e) => {
      // Aula refeita na outra janela: carrega a nova.
      if (e.aula !== versao) {
        versao = e.aula
        setRegistro(registroDoVideo(videoId))
      }
      ultimo = Date.now()
      perguntas = 0
      setFechada(false)
      setEstado(e)
    })
    c.comandar({ tipo: 'ola' })
    const id = setInterval(() => {
      if (Date.now() - ultimo < SILENCIO_MS) return
      if (perguntas >= SEM_RESPOSTA) return setFechada(true)
      perguntas += 1
      c.comandar({ tipo: 'ola' })
    }, A_CADA_MS)
    return () => {
      clearInterval(id)
      c.fechar()
    }
  }, [videoId, sessao])

  if (!registro)
    return (
      <main className="nao-encontrada">
        <h1>Este vídeo ainda não tem aula</h1>
        <a href="/">Voltar ao início</a>
        <SeletorDeTema />
      </main>
    )

  const comandar = (c: Comando) => canal.current?.comandar(c)
  const { aula, legenda } = registro
  return (
    <div className="tela so-paineis">
      <header className="topo">
        <h1>{legenda.titulo}</h1>
        <SeletorDeTema />
        {estado && !fechada && (
          <p className="acompanhando">
            <span aria-hidden="true" />
            <strong>{emMinutos(estado.t)}</strong> · Acompanhando o vídeo na outra tela
          </p>
        )}
        <Assunto area={aula.materia} />
        <Escolha<Nivel>
          rotulo="Nível"
          opcoes={[['curioso', 'Curioso'], ['estudante', 'Estudante']]}
          valor={estado?.nivel ?? registro.nivel}
          aoEscolher={(nivel) => comandar({ tipo: 'nivel', nivel })}
        />
        <button
          type="button"
          className="botao-leve"
          onClick={() => {
            comandar({ tipo: 'juntar' })
            window.close()
          }}
        >
          Juntar os painéis
        </button>
      </header>
      <main>
        {fechada && (
          <p className="alerta-de-gravacao" role="alert">
            A janela do vídeo foi fechada. <a href={`/assistir/${videoId}`}>Abrir o vídeo aqui</a>
          </p>
        )}
        {!estado ? (
          !fechada && <p role="status">Esperando a janela do vídeo…</p>
        ) : estado.aoVivo ? (
          <Espelho key={estado.aula} aula={aula} estado={estado} comandar={comandar} />
        ) : (
          <p>Só o vídeo por enquanto. Tudo fica guardado para o final.</p>
        )}
        <footer>
          <p>{rodape(aula)}</p>
        </footer>
      </main>
    </div>
  )
}

/** Os mesmos painéis, seguindo o tempo, o nível e o Fixar da janela do vídeo. */
function Espelho({ aula, estado, comandar }: { aula: Aula; estado: Estado; comandar(c: Comando): void }) {
  const { t, nivel, fixadaId, tocando } = estado
  const paineis = usePaineis(aula, t, nivel, tocando)
  // Durante o desenho, e não depois: a cena nova já nasce sabendo que foi um salto.
  const [antes, setAntes] = useState({ t, nivel })
  if (t !== antes.t || nivel !== antes.nivel) {
    const passo = t - antes.t
    setAntes({ t, nivel })
    if (passo < -0.5 || passo > 1.5 || nivel !== antes.nivel) paineis.saltar(t, nivel)
  }
  useEffect(() => paineis.fixarEm(fixadaId), [fixadaId])

  const fixar = (cenaId: string | null) => {
    paineis.fixarEm(cenaId)
    comandar({ tipo: 'fixar', cenaId })
  }
  return (
    <Paineis
      paineis={{
        ...paineis,
        fixar: () => fixar(paineis.cena?.id ?? null),
        soltar: () => fixar(null),
        trocarJeito: () => {
          paineis.trocarJeito()
          comandar({ tipo: 'fixar', cenaId: paineis.cena?.id ?? null })
        },
      }}
      aula={aula}
      nivel={nivel}
      t={t}
    />
  )
}
