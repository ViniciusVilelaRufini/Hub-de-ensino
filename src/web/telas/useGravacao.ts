// O registro do vídeo no navegador: grava quando muda, a cada 5 segundos e ao sair.
import { useEffect, useRef, useState } from 'react'
import { guardados, type Guardado } from '../guardados'

type Mudancas = Partial<Pick<Guardado, 'nivel' | 'momento' | 'parouEm' | 'terminou' | 'momentos'>>

/** Devolve verdadeiro quando a última gravação falhou. */
export function useGravacao(base: Guardado, atual: Mudancas): boolean {
  const [falhou, setFalhou] = useState(false)
  const dados = useRef(atual)
  dados.current = atual

  const gravar = useRef(() => {
    const guardado = guardados.ler(base.legenda.videoId) ?? base
    setFalhou(!guardados.salvar({ ...guardado, ...dados.current, atualizadoEm: new Date().toISOString() }))
  }).current

  useEffect(() => {
    const id = setInterval(gravar, 5000)
    window.addEventListener('pagehide', gravar)
    return () => {
      clearInterval(id)
      window.removeEventListener('pagehide', gravar)
      gravar()
    }
  }, [gravar])

  const { nivel, momento, terminou, momentos } = atual
  const anterior = useRef({ nivel, momento, terminou, momentos })
  useEffect(() => {
    const a = anterior.current
    if (a.nivel === nivel && a.momento === momento && a.terminou === terminou && a.momentos === momentos) return
    anterior.current = { nivel, momento, terminou, momentos }
    gravar()
  }, [nivel, momento, terminou, momentos, gravar])

  return falhou
}
