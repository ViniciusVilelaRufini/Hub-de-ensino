// Se a conexão em uso é o plano do ChatGPT, como o servidor contou. O navegador só lembra a última
// resposta, para o aviso já estar certo quando a tela abre.
import { useSyncExternalStore } from 'react'
import type { Conexao } from '../shared/tipos'

const CHAVE = 'hub:plano-chatgpt'
const ouvintes = new Set<() => void>()

export const USO_DO_CHATGPT = 'https://chatgpt.com/settings/usage'

export function anotarPlano(conexoes: Conexao[]): void {
  try {
    if (conexoes.some((c) => c.ativa && c.provedor === 'openai' && c.modo === 'login')) localStorage.setItem(CHAVE, '1')
    else localStorage.removeItem(CHAVE)
  } catch {
    // Sem armazenamento, só não há o lembrete.
  }
  ouvintes.forEach((avisar) => avisar())
}

export function usandoOPlano(): boolean {
  try {
    return localStorage.getItem(CHAVE) === '1'
  } catch {
    return false
  }
}

const assinar = (ouvinte: () => void) => {
  ouvintes.add(ouvinte)
  return () => void ouvintes.delete(ouvinte)
}

export const useNoPlano = () => useSyncExternalStore(assinar, usandoOPlano)
