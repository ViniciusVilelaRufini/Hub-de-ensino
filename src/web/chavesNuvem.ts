import { ChaveInvalida, conferirChave } from '../shared/chaves'
import type { Conexao, Provedor } from '../shared/tipos'

const CHAVE_STORAGE = 'hub-de-ensino:chaves:v1'
const PROVEDORES: Provedor[] = ['claude', 'openai']

type DadosNuvem = {
  ativa: Provedor | null
  claude?: string
  openai?: string
  youtube?: string
}

/** Verdadeiro quando o site está rodando fora do computador local (ex: Vercel). */
export const ehNuvem = (): boolean =>
  typeof window !== 'undefined' && Boolean(window.location?.hostname) && !['127.0.0.1', 'localhost'].includes(window.location.hostname)

function ler(): DadosNuvem {
  try {
    const bruto = localStorage.getItem(CHAVE_STORAGE)
    if (!bruto) return { ativa: null }
    const d = JSON.parse(bruto) as Partial<DadosNuvem>
    return {
      ativa: d.ativa === 'claude' || d.ativa === 'openai' ? d.ativa : null,
      claude: typeof d.claude === 'string' ? d.claude : undefined,
      openai: typeof d.openai === 'string' ? d.openai : undefined,
      youtube: typeof d.youtube === 'string' ? d.youtube : undefined,
    }
  } catch {
    return { ativa: null }
  }
}

function gravar(dados: DadosNuvem): void {
  if (!dados.ativa || !dados[dados.ativa]) dados.ativa = PROVEDORES.find((p) => dados[p]) ?? null
  localStorage.setItem(CHAVE_STORAGE, JSON.stringify(dados))
}

export function listarChavesNuvem(): Conexao[] {
  const dados = ler()
  return PROVEDORES.flatMap((provedor): Conexao[] => {
    const chave = dados[provedor]
    return chave ? [{ provedor, modo: 'chave', final: chave.slice(-4), ativa: dados.ativa === provedor }] : []
  })
}

export function salvarChaveNuvem(p: Provedor, bruta: string): Conexao[] {
  const chave = conferirChave(p, bruta)
  const dados = ler()
  dados[p] = chave
  if (!dados.ativa) dados.ativa = p
  gravar(dados)
  return listarChavesNuvem()
}

export function ativarChaveNuvem(p: Provedor): Conexao[] {
  const dados = ler()
  if (!dados[p]) throw new ChaveInvalida('Essa IA não está conectada.')
  dados.ativa = p
  gravar(dados)
  return listarChavesNuvem()
}

export function removerChaveNuvem(p: Provedor): Conexao[] {
  const dados = ler()
  delete dados[p]
  gravar(dados)
  return listarChavesNuvem()
}

export const lerYoutubeNuvem = () => ({ final: ler().youtube?.slice(-4) ?? null })

export function salvarYoutubeNuvem(bruta: string) {
  const chave = conferirChave('youtube', bruta)
  const dados = ler()
  dados.youtube = chave
  gravar(dados)
  return lerYoutubeNuvem()
}

export function removerYoutubeNuvem() {
  const dados = ler()
  delete dados.youtube
  gravar(dados)
  return lerYoutubeNuvem()
}

export function cabecalhosNuvem(): Record<string, string> {
  if (!ehNuvem()) return {}
  const dados = ler()
  const cab: Record<string, string> = {}
  if (dados.ativa) cab['x-hub-provedor'] = dados.ativa
  if (dados.claude) cab['x-hub-claude'] = dados.claude
  if (dados.openai) cab['x-hub-openai'] = dados.openai
  if (dados.youtube) cab['x-hub-youtube'] = dados.youtube
  return cab
}
