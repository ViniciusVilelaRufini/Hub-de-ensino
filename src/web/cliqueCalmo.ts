// Para os testes: quem clica depois de ler a tela. Os botões que pagam recusam o clique que chega junto com ela.
import { vi } from 'vitest'

/** Sempre adiante do relógio, mesmo o falso, e do clique calmo anterior, que pode ter desenhado uma tela. */
let depois = 1e12

export function comCalma(clicar: () => void) {
  const relogio = vi.spyOn(performance, 'now').mockReturnValue((depois += 1000))
  try {
    clicar()
  } finally {
    relogio.mockRestore()
  }
}
