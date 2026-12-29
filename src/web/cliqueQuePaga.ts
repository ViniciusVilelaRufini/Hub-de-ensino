// Os botões que pagam: só vale o clique dado de propósito, depois de a tela aparecer.
import { useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react'

/** Um clique duplo devagar já se diz o primeiro: por este tempo, o que chega é resto da tela anterior. */
const CALMA_MS = 400

/** `desde` muda quando aparece outra tela, outra fase ou um aviso que muda o preço. */
export function useCliqueQuePaga(desde: string | number) {
  const apareceu = useRef(0)
  useLayoutEffect(() => void (apareceu.current = performance.now()), [desde])
  return {
    recusar: (e: MouseEvent) => e.detail > 1 || performance.now() - apareceu.current < CALMA_MS,
    segurar: semEnterSegurado,
  }
}

/** Enter segurado clicaria de novo a cada repetição. */
export const semEnterSegurado = (e: KeyboardEvent) => {
  if (e.repeat && e.key === 'Enter') e.preventDefault()
}
