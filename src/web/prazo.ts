/** Quanto uma conferência antes de começar pode demorar. */
const PRAZO_MS = 5000

class Demorou extends Error {}
/** O que dizer da falha: o servidor que só demorou não está fora do ar. */
export type SemResposta = 'servidor' | 'demorou'
export const porQueFalhou = (erro: unknown): SemResposta => (erro instanceof Demorou ? 'demorou' : 'servidor')

/** Falha se a resposta não vier no prazo; a que chegar depois é ignorada. */
export async function comPrazo<T>(pedir: (sinal: AbortSignal) => Promise<T>): Promise<T> {
  const pedido = new AbortController()
  let prazo: ReturnType<typeof setTimeout> | undefined
  const demorou = new Promise<never>((_, falhou) => {
    prazo = setTimeout(() => {
      falhou(new Demorou())
      pedido.abort()
    }, PRAZO_MS)
  })
  try {
    return await Promise.race([pedir(pedido.signal), demorou])
  } finally {
    clearTimeout(prazo)
  }
}
