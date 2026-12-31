import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'

const PREFIXO_AULAS = 'hub:v1:'

let cliente: SupabaseClient | null | undefined

function obterCliente(): SupabaseClient | null {
  if (cliente !== undefined) return cliente
  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const chave = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
  cliente = url && chave ? createClient(url, chave) : null
  return cliente
}

export const supabaseConfigurado = (): boolean => obterCliente() !== null

export async function sessaoAtual(): Promise<Session | null> {
  const sb = obterCliente()
  if (!sb) return null
  const { data } = await sb.auth.getSession()
  return data.session
}

export function ouvirSessao(aoMudar: (sessao: Session | null) => void): () => void {
  const sb = obterCliente()
  if (!sb) return () => {}
  const { data } = sb.auth.onAuthStateChange((_evento, sessao) => aoMudar(sessao))
  return () => data.subscription.unsubscribe()
}

export async function entrarComEmail(email: string, senha: string): Promise<{ ok: true } | { ok: false; mensagem: string }> {
  const sb = obterCliente()
  if (!sb) return { ok: false, mensagem: 'Login na nuvem não configurado.' }
  const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: senha })
  if (error) return { ok: false, mensagem: traduzirErro(error.message) }
  await sincronizarNuvem().catch(() => {})
  return { ok: true }
}

export async function cadastrarComEmail(
  email: string,
  senha: string,
): Promise<{ ok: true; precisaConfirmar: boolean } | { ok: false; mensagem: string }> {
  const sb = obterCliente()
  if (!sb) return { ok: false, mensagem: 'Login na nuvem não configurado.' }
  const { data, error } = await sb.auth.signUp({ email: email.trim(), password: senha })
  if (error) return { ok: false, mensagem: traduzirErro(error.message) }
  const precisaConfirmar = !data.session
  if (data.session) await sincronizarNuvem().catch(() => {})
  return { ok: true, precisaConfirmar }
}

export async function sairDaConta(): Promise<void> {
  const sb = obterCliente()
  if (!sb) return
  await sb.auth.signOut()
}

/** Envia as aulas deste navegador e traz as da nuvem que forem mais recentes (ou novas aqui). */
export async function sincronizarNuvem(): Promise<{ enviadas: number; recebidas: number }> {
  const sb = obterCliente()
  if (!sb) return { enviadas: 0, recebidas: 0 }
  const { data: sessao } = await sb.auth.getSession()
  const userId = sessao.session?.user?.id
  if (!userId) return { enviadas: 0, recebidas: 0 }

  const { data: remotas, error } = await sb.from('hub_dados').select('chave, valor, updated_at').eq('user_id', userId)
  if (error) throw error

  const mapaRemoto = new Map<string, { valor: unknown; updatedAt: number }>()
  for (const r of remotas ?? []) {
    mapaRemoto.set(r.chave, { valor: r.valor, updatedAt: Date.parse(r.updated_at) || 0 })
  }

  let enviadas = 0
  let recebidas = 0

  for (let i = 0; i < localStorage.length; i++) {
    const chave = localStorage.key(i)
    if (!chave?.startsWith(PREFIXO_AULAS)) continue
    try {
      const valor = JSON.parse(localStorage.getItem(chave) ?? 'null') as { atualizadoEm?: string } | null
      if (!valor) continue
      const localTs = Date.parse(valor.atualizadoEm ?? '') || 0
      const remoto = mapaRemoto.get(chave)
      if (!remoto || localTs > remoto.updatedAt) {
        const { error: upErr } = await sb.from('hub_dados').upsert(
          { user_id: userId, chave, valor, updated_at: new Date(localTs || Date.now()).toISOString() },
          { onConflict: 'user_id,chave' },
        )
        if (!upErr) enviadas++
      }
    } catch {
      // ignora item corrompido
    }
  }

  for (const [chave, remoto] of mapaRemoto) {
    if (!chave.startsWith(PREFIXO_AULAS)) continue
    try {
      const bruto = localStorage.getItem(chave)
      const localTs = bruto ? Date.parse((JSON.parse(bruto) as { atualizadoEm?: string })?.atualizadoEm ?? '') || 0 : 0
      if (!bruto || remoto.updatedAt > localTs) {
        localStorage.setItem(chave, JSON.stringify(remoto.valor))
        recebidas++
      }
    } catch {
      // ignora
    }
  }

  return { enviadas, recebidas }
}

function traduzirErro(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.'
  if (/email not confirmed/i.test(msg)) return 'Confirme o seu e-mail antes de entrar.'
  if (/already registered/i.test(msg)) return 'Já existe uma conta com este e-mail.'
  if (/password should be at least/i.test(msg)) return 'A senha precisa ter pelo menos 6 caracteres.'
  return msg
}
