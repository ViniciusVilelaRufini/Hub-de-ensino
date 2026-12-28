// O registro do vídeo no navegador: grava quando muda, a cada 5 segundos e ao sair.
import { useEffect, useRef, useState } from 'react'
import { aulaEmMemoria, guardarOuManter } from '../aulasDaAba'
import { guardados, type Guardado, type Momento } from '../guardados'

type Mudancas = Partial<Pick<Guardado, 'nivel' | 'momento' | 'parouEm' | 'terminou' | 'momentos' | 'respostas'>>

/** Aplica sobre os momentos guardados só o que esta aba criou, mudou ou apagou. */
function juntar(guardadosAgora: Momento[], antes: Momento[], atuais: Momento[]): Momento[] {
  const anteriores = new Map(antes.map((m) => [m.id, m]))
  const ids = new Set(atuais.map((m) => m.id))
  const juntos = guardadosAgora.filter((m) => ids.has(m.id) || !anteriores.has(m.id))
  for (const momento of atuais) {
    if (anteriores.get(momento.id) === momento) continue
    const i = juntos.findIndex((m) => m.id === momento.id)
    if (i < 0) juntos.push(momento)
    else juntos[i] = momento
  }
  return juntos
}

/**
 * Outra aba pode estar com o mesmo vídeo: cada uma grava só o que mudou nela.
 * Devolve verdadeiro quando a última gravação falhou.
 */
export function useGravacao(base: Guardado, atual: Mudancas): boolean {
  const [falhou, setFalhou] = useState(false)
  const dados = useRef(atual)
  dados.current = atual
  /** O que esta aba já viu guardado. */
  const gravado = useRef<Mudancas>(base)

  const gravar = useRef(() => {
    const naAba = aulaEmMemoria(base.legenda.videoId)
    const guardado = naAba ?? guardados.ler(base.legenda.videoId)
    const antes = gravado.current
    const agora = dados.current
    const mudancas: Mudancas = Object.fromEntries(
      Object.entries(agora).filter(([campo, valor]) => antes[campo as keyof Mudancas] !== valor),
    )
    // O que só está na aba continua tentando ir para o navegador.
    if (guardado && !naAba && Object.keys(mudancas).length === 0) return
    if (mudancas.momentos && guardado)
      mudancas.momentos = juntar(guardado.momentos, antes.momentos ?? [], mudancas.momentos)

    const salvou = guardarOuManter({
      ...(guardado ?? { ...base, ...agora }),
      ...mudancas,
      atualizadoEm: new Date().toISOString(),
    })
    // Guardado ou mantido na aba, o que mudou já está lá.
    gravado.current = { ...antes, ...agora }
    setFalhou(!salvou)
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

  const { nivel, momento, terminou, momentos, respostas } = atual
  const anterior = useRef([nivel, momento, terminou, momentos, respostas])
  useEffect(() => {
    const agora = [nivel, momento, terminou, momentos, respostas]
    if (agora.every((valor, i) => valor === anterior.current[i])) return
    anterior.current = agora
    gravar()
  }, [nivel, momento, terminou, momentos, respostas, gravar])

  return falhou
}
