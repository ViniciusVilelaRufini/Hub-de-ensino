/**
 * Registra uma falha da IA só com o que identifica o problema: tipo, status, código e id do
 * pedido. Nunca a mensagem, os cabeçalhos, a chave ou a legenda.
 */
export function registrarFalha(provedor: string, nome: string, dados: Record<string, unknown> = {}): void {
  const partes = Object.entries(dados)
    // Só valores curtos e sem espaços: um texto solto poderia trazer o que não deve.
    .filter(([, valor]) => /^[\w.:-]{1,80}$/.test(String(valor ?? '')))
    .map(([campo, valor]) => `${campo}=${String(valor)}`)
  console.warn([`${new Date().toISOString()} Falha da IA (${provedor}): ${nome}`, ...partes].join(' '))
}
