// Do lado do vídeo: abre a janela dos painéis, conta o que se passa e atende o que ela pede.
import { useEffect, useRef, useState } from 'react'
import { abrirCanal, type Comando, type Estado } from '../canal'

/** Publica sempre, mesmo pausado: a outra janela pode abrir ou recarregar a qualquer hora. */
const A_CADA_MS = 250
const CONFERIR_MS = 500

/** Uma por aba e por vídeo; sobrevive a recarregar a aba. */
function sessaoDaAba(videoId: string): string {
  const chave = `hub:sessao:${videoId}`
  const nova = Math.random().toString(36).slice(2, 10)
  try {
    const guardada = sessionStorage.getItem(chave)
    if (guardada) return guardada
    sessionStorage.setItem(chave, nova)
  } catch {
    // Sem armazenamento, vale até recarregar.
  }
  return nova
}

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
