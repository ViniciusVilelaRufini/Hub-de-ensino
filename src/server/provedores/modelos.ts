export const MODELO_CLAUDE = 'claude-opus-5-6'
export const MODELO_OPENAI = 'gpt-6.3-astra'
export const MODELO_CURTO_CLAUDE = 'claude-haiku-5-5'
export const MODELO_CURTO_OPENAI = 'gpt-6-luna'

/** Dólares por milhão de tokens. */
const PRECOS: Record<string, { entrada: number; saida: number }> = {
  'claude-opus-5-6': { entrada: 4, saida: 20 },
  'claude-haiku-5-5': { entrada: 0.1, saida: 0.5 },
  'gpt-6.3-astra': { entrada: 8, saida: 40 },
  'gpt-6-luna': { entrada: 0.1, saida: 0.5 },
}

/** Cada pesquisa na internet, nos dois provedores: US$ 10 por mil. */
export const PRECO_DA_PESQUISA = 0.01

/** Custo de um pedido em dólares; `null` quando não sabemos o preço do modelo. */
export function custoEmDolares(modelo: string, uso: { entrada: number; saida: number }): number | null {
  const preco = PRECOS[modelo]
  return preco ? (uso.entrada * preco.entrada + uso.saida * preco.saida) / 1e6 : null
}
