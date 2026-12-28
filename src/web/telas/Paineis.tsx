// A segunda janela: só os painéis. Quem toca o vídeo e quem grava é a outra; esta só lê.
import { useEffect, useRef, useState } from 'react'
import type { Aula, Nivel } from '../../shared/tipos'
import { abrirCanal, type Comando, type Estado } from '../canal'
import { Assunto } from '../partes/Assunto'
import { Escolha } from '../partes/Escolha'
import { Paineis } from '../partes/Paineis'
import { rodape } from '../partes/rodape'
import { usePaineis } from '../partes/usePaineis'
import { registroDoVideo } from '../registroPronto'

/** Sem notícia do vídeo por este tempo, a janela dele fechou. */
const SILENCIO_MS = 3000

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
    let versao: string | undefined
    c.aoAdeus(() => setFechada(true))
    c.aoEstado((e) => {
      // Aula refeita na outra janela: carrega a nova.
      if (e.aula !== versao) {
        versao = e.aula
        setRegistro(registroDoVideo(videoId))
      }
      ultimo = Date.now()
      setFechada(false)
      setEstado(e)
    })
    c.comandar({ tipo: 'ola' })
    const id = setInterval(() => Date.now() - ultimo >= SILENCIO_MS && setFechada(true), 500)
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
      </main>
    )

  const comandar = (c: Comando) => canal.current?.comandar(c)
  const { aula, legenda } = registro
  return (
    <div className="tela so-paineis">
      <header className="topo">
        <h1>{legenda.titulo}</h1>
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
          Juntar de volta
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
  const antes = useRef({ t, nivel })
  useEffect(() => {
    const passo = t - antes.current.t
    if (passo < -0.5 || passo > 1.5 || nivel !== antes.current.nivel) paineis.saltar(t, nivel)
    antes.current = { t, nivel }
  }, [t, nivel])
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
