/** Quanto uma conferência antes de começar pode demorar antes de contar como servidor fora do ar. */
const PRAZO_MS = 5000

/** Falha se a resposta não vier no prazo; a que chegar depois é ignorada. */
export async function comPrazo<T>(pedir: (sinal: AbortSignal) => Promise<T>): Promise<T> {
  const pedido = new AbortController()
  let prazo: ReturnType<typeof setTimeout> | undefined
  const demorou = new Promise<never>((_, falhou) => {
    prazo = setTimeout(() => {
      falhou(new Error('demorou'))
      pedido.abort()
    }, PRAZO_MS)
  })
  try {
    return await Promise.race([pedir(pedido.signal), demorou])
  } finally {
    clearTimeout(prazo)
  }
}
