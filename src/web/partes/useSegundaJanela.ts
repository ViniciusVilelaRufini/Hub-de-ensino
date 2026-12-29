// Do lado do vídeo: abre a janela dos painéis, conta o que se passa e atende o que ela pede.
import { useEffect, useRef, useState } from 'react'
import { abrirCanal, type Comando, type Estado } from '../canal'

/** Publica sempre, mesmo pausado: a outra janela pode abrir ou recarregar a qualquer hora. */
const A_CADA_MS = 250
const CONFERIR_MS = 500

const chaveDaSessao = (videoId: string) => `hub:sessao:${videoId}`

/** Sem armazenamento, a sessão vale até recarregar. */
function noArmazenamento<T>(fazer: () => T): T | undefined {
  try {
    return fazer()
  } catch {
    return undefined
  }
}

/** Uma por aba e por vídeo; sobrevive a recarregar a aba. */
const sessaoDaAba = (videoId: string): string =>
  noArmazenamento(() => sessionStorage.getItem(chaveDaSessao(videoId))) ?? Math.random().toString(36).slice(2, 10)

export function useSegundaJanela(videoId: string, estado: Estado, aoComando: (c: Comando) => void) {
  const [janela, setJanela] = useState<Window | null>(null)
  const [bloqueada, setBloqueada] = useState(false)
  const [sessao] = useState(() => sessaoDaAba(videoId))
  const atual = useRef({ estado, aoComando, janela })
  atual.current = { estado, aoComando, janela }

  const juntar = () => {
    atual.current.janela?.close()
    setJanela(null)
  }

  // Duplicar a aba copia o armazenamento dela: a sessão só fica lá entre sair e voltar.
  useEffect(() => {
    const guardar = () => void noArmazenamento(() => sessionStorage.setItem(chaveDaSessao(videoId), sessao))
    const retirar = () => void noArmazenamento(() => sessionStorage.removeItem(chaveDaSessao(videoId)))
    retirar()
    window.addEventListener('pagehide', guardar)
    window.addEventListener('pageshow', retirar)
    return () => {
      window.removeEventListener('pagehide', guardar)
      window.removeEventListener('pageshow', retirar)
      guardar()
    }
  }, [videoId, sessao])

  useEffect(() => {
    const canal = abrirCanal(videoId, sessao)
    const publicar = () => canal.publicar(atual.current.estado)
    canal.aoComando((c) => {
      if (c.tipo === 'ola') return publicar()
      if (c.tipo === 'juntar') return juntar()
      atual.current.aoComando(c)
    })
    const id = setInterval(publicar, A_CADA_MS)
    // Fechar ou sair do vídeo avisa a outra janela na hora.
    window.addEventListener('pagehide', canal.despedir)
    return () => {
      clearInterval(id)
      window.removeEventListener('pagehide', canal.despedir)
      canal.despedir()
      canal.fechar()
    }
  }, [videoId, sessao])

  useEffect(() => {
    if (!janela) return
    const id = setInterval(() => janela.closed && setJanela(null), CONFERIR_MS)
    return () => clearInterval(id)
  }, [janela])

  return {
    separados: janela !== null,
    bloqueada,
    juntar,
    abrir() {
      // O nome repetido reaproveita a janela deste vídeo em vez de abrir outra.
      const nova = window.open(`/paineis/${videoId}?s=${sessao}`, `hub-paineis-${videoId}-${sessao}`, 'popup,width=560,height=900')
      setBloqueada(!nova)
      setJanela(nova)
    },
  }
}
