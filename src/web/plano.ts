// Lembra, neste navegador, se a conexão em uso é o plano do ChatGPT, para avisar perto dos pedidos.
import type { Conexao } from '../shared/tipos'

const CHAVE = 'hub:plano-chatgpt'

export const USO_DO_CHATGPT = 'https://chatgpt.com/settings/usage'

export function anotarPlano(conexoes: Conexao[]): void {
  try {
    if (conexoes.some((c) => c.ativa && c.provedor === 'openai' && c.modo === 'login')) localStorage.setItem(CHAVE, '1')
    else localStorage.removeItem(CHAVE)
  } catch {
    // Sem armazenamento, só não há o lembrete.
  }
}

export function usandoOPlano(): boolean {
  try {
    return localStorage.getItem(CHAVE) === '1'
  } catch {
    return false
  }
}
