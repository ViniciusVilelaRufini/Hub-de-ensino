// O player oficial do YouTube. Nada nosso fica por cima dele.
import { useEffect, useRef } from 'react'

export type ControlePlayer = {
  tempo(): number
  duracao(): number
  irPara(s: number): void
  tocar(): void
  pausar(): void
}

export type PropsDoPlayer = {
  videoId: string
  inicio: number
  aoPronto: (c: ControlePlayer) => void
  aoEstado: (e: 'tocando' | 'pausado' | 'fim') => void
  /** Código do YouTube; 0 quando o player nem chegou a carregar. */
  aoErro: (codigo: number) => void
}

type PlayerDoYoutube = {
  getCurrentTime(): number
  getDuration(): number
  seekTo(s: number, buscarNoServidor: boolean): void
  playVideo(): void
  pauseVideo(): void
  destroy(): void
}
type ApiDoYoutube = { Player: new (alvo: HTMLElement, opcoes: object) => PlayerDoYoutube }

declare global {
  interface Window {
    YT?: ApiDoYoutube
    onYouTubeIframeAPIReady?: () => void
  }
}

const SCRIPT = 'https://www.youtube.com/iframe_api'
const PRAZO_MS = 15_000
let carregando: Promise<ApiDoYoutube> | null = null

function carregarApi(): Promise<ApiDoYoutube> {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (carregando && document.querySelector(`script[src="${SCRIPT}"]`)) return carregando
  carregando = new Promise((pronto, falhou) => {
    const script = document.createElement('script')
    script.src = SCRIPT
    script.onerror = () => {
      esquecerApi()
      falhou(new Error('A API do YouTube não carregou.'))
    }
    window.onYouTubeIframeAPIReady = () => pronto(window.YT!)
    document.head.append(script)
  })
  return carregando
}

/** Depois de uma falha, a próxima tentativa carrega tudo de novo. */
function esquecerApi() {
  if (window.YT?.Player) return
  document.querySelector(`script[src="${SCRIPT}"]`)?.remove()
  delete window.YT
  carregando = null
}

const ESTADOS: Record<number, 'tocando' | 'pausado' | 'fim'> = { 1: 'tocando', 2: 'pausado', 0: 'fim' }

export function Player(props: PropsDoPlayer) {
  const caixa = useRef<HTMLDivElement>(null)
  const atuais = useRef(props)
  atuais.current = props

  useEffect(() => {
    let vivo = true
    let player: PlayerDoYoutube | null = null
    // A API troca este elemento por um iframe, então o React não pode ser o dono dele.
    const alvo = document.createElement('div')
    caixa.current!.append(alvo)

    const desistir = () => {
      if (!vivo) return
      clearTimeout(prazo)
      esquecerApi()
      atuais.current.aoErro(0)
    }
    const prazo = setTimeout(desistir, PRAZO_MS)

    carregarApi().then((api) => {
      if (!vivo) return
      player = new api.Player(alvo, {
        host: 'https://www.youtube-nocookie.com',
        videoId: props.videoId,
        width: '100%',
        height: '100%',
        playerVars: { playsinline: 1, rel: 0, origin: window.location.origin, start: Math.floor(atuais.current.inicio) },
        events: {
          onReady: () => {
            clearTimeout(prazo)
            const p = player!
            atuais.current.aoPronto({
              tempo: () => p.getCurrentTime(),
              duracao: () => p.getDuration(),
              irPara: (s: number) => p.seekTo(s, true),
              tocar: () => p.playVideo(),
              pausar: () => p.pauseVideo(),
            })
          },
          onStateChange: ({ data }: { data: number }) => {
            const estado = ESTADOS[data]
            if (estado) atuais.current.aoEstado(estado)
          },
          onError: ({ data }: { data: number }) => {
            clearTimeout(prazo)
            atuais.current.aoErro(data)
          },
        },
      })
    }, desistir)

    const lugar = caixa.current!
    return () => {
      vivo = false
      clearTimeout(prazo)
      player?.destroy()
      lugar.replaceChildren()
    }
  }, [props.videoId])

  return <div ref={caixa} className="quadro-youtube" />
}
