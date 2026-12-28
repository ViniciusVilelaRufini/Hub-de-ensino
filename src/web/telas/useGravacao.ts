// O registro do vídeo no navegador: grava quando muda, a cada 5 segundos e ao sair.
import { useEffect, useRef, useState } from 'react'
import { aulaEmMemoria, esquecerDaAba, guardarOuManter } from '../aulasDaAba'
import { guardados, type Guardado } from '../guardados'
import { aplicar, igual, type Mudancas } from '../juntar'

/**
 * Outra aba pode estar com o mesmo vídeo: cada uma grava só o que mudou nela, e um vídeo apagado
 * em outra aba não volta.
 */
export function useGravacao(base: Guardado, atual: Mudancas) {
  const id = base.legenda.videoId
  const [falhou, setFalhou] = useState(false)
  const [removido, setRemovido] = useState(false)
  const dados = useRef(atual)
  dados.current = atual
  /** O que desta aba já está no navegador, e o que ela já tentou guardar. */
  const gravado = useRef<Mudancas>(base)
  const tentado = useRef<Mudancas>(base)
  /** A aula pronta pode nunca ter sido guardada: essa não foi apagada por ninguém. */
  const [jaGuardado] = useState(() => ({ sim: !guardados.sumiu(id) }))
  const foiApagado = useRef(() => jaGuardado.sim && guardados.sumiu(id)).current

  const gravar = useRef(() => {
    if (foiApagado()) {
      esquecerDaAba(id)
      return setRemovido(true)
    }
    const naAba = aulaEmMemoria(id)
    const guardado = naAba ?? guardados.ler(id)
    const agora = dados.current
    const semNovidade = Object.entries(agora).every(([campo, valor]) => igual(tentado.current[campo as keyof Mudancas], valor))
    tentado.current = { ...tentado.current, ...agora }
    let salvou: boolean
    if (guardado && semNovidade) {
      if (!naAba) return
      // Só tenta levar para o navegador o que ficou na aba, sem parecer mais novo do que é.
      salvou = guardarOuManter(naAba)
    } else {
      const registro = guardado ? aplicar(guardado, gravado.current, agora, base.aula) : { ...base, ...agora }
      salvou = guardarOuManter({ ...registro, atualizadoEm: new Date().toISOString() })
    }
    if (salvou) {
      gravado.current = tentado.current
      jaGuardado.sim = true
    }
    setFalhou(!salvou)
  }).current

  useEffect(() => {
    const relogio = setInterval(gravar, 5000)
    window.addEventListener('pagehide', gravar)
    return () => {
      clearInterval(relogio)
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

  return { falhou, removido, foiApagado }
}

export const AVISO_DE_REMOVIDO = 'Este vídeo foi removido em outra aba. O que você fizer aqui não será guardado.'
