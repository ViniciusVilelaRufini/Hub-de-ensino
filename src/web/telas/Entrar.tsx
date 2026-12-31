import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Cabecalho } from '../partes/Cabecalho'
import {
  cadastrarComEmail,
  entrarComEmail,
  ouvirSessao,
  sairDaConta,
  sessaoAtual,
  sincronizarNuvem,
  supabaseConfigurado,
} from '../supabase'

export function Entrar() {
  const configurado = supabaseConfigurado()
  const [sessao, setSessao] = useState<Session | null>(null)
  const [modo, setModo] = useState<'entrar' | 'cadastrar'>('entrar')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  useEffect(() => {
    if (!configurado) return
    void sessaoAtual().then(setSessao)
    return ouvirSessao(setSessao)
  }, [configurado])

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    setAviso(null)
    setOcupado(true)
    try {
      if (modo === 'entrar') {
        const r = await entrarComEmail(email, senha)
        if (!r.ok) setErro(r.mensagem)
        else setAviso('Entrada feita e aulas sincronizadas.')
      } else {
        const r = await cadastrarComEmail(email, senha)
        if (!r.ok) setErro(r.mensagem)
        else if (r.precisaConfirmar) setAviso('Conta criada! Confira seu e-mail para confirmar o cadastro.')
        else setAviso('Conta criada e conectada.')
      }
    } finally {
      setOcupado(false)
    }
  }

  async function sincronizar() {
    setErro(null)
    setAviso(null)
    setOcupado(true)
    try {
      const { enviadas, recebidas } = await sincronizarNuvem()
      setAviso(`Sincronizado: ${enviadas} enviada(s) e ${recebidas} recebida(s).`)
    } catch {
      setErro('Não deu para sincronizar agora. Tente de novo.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="tela entrada">
      <Cabecalho atual="/entrar">
        <a className="link-do-topo" href="/">
          Voltar ao início
        </a>
      </Cabecalho>
      <main className="conectar">
        <h1>
          Entrar <em>no hub</em>
        </h1>
        <p>
          Com uma conta, as suas aulas, anotações e revisões acompanham você em qualquer navegador. As suas chaves de IA
          continuam guardadas apenas no seu navegador.
        </p>

        {!configurado ? (
          <section className="cartao-de-conexao surge" aria-labelledby="login-nao-configurado">
            <h2 id="login-nao-configurado">Login na nuvem ainda não ativado</h2>
            <p>
              Para ativar o login entre dispositivos, configure <code>VITE_SUPABASE_URL</code> e{' '}
              <code>VITE_SUPABASE_ANON_KEY</code> nas variáveis de ambiente do projeto (Vercel) e rode{' '}
              <code>supabase/schema.sql</code> no Supabase.
            </p>
            <p>Enquanto isso, você já pode usar o site normalmente: tudo fica salvo neste navegador.</p>
          </section>
        ) : sessao ? (
          <section className="cartao-de-conexao surge" aria-labelledby="conta-conectada">
            <h2 id="conta-conectada">Conta conectada</h2>
            <p>
              Conectado como <strong>{sessao.user.email}</strong>.
            </p>
            <div className="botoes" style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
              <button type="button" className="principal" disabled={ocupado} onClick={sincronizar}>
                {ocupado ? 'Sincronizando…' : 'Sincronizar agora'}
              </button>
              <button
                type="button"
                className="botao-leve"
                disabled={ocupado}
                onClick={() => void sairDaConta().then(() => setAviso('Você saiu da conta.'))}
              >
                Sair da conta
              </button>
            </div>
            {aviso && (
              <p className="teste-certo" role="status">
                {aviso}
              </p>
            )}
            {erro && (
              <p className="erro-do-campo" role="alert">
                {erro}
              </p>
            )}
          </section>
        ) : (
          <section className="cartao-de-conexao surge" aria-labelledby="titulo-entrar">
            <h2 id="titulo-entrar">{modo === 'entrar' ? 'Entrar com e-mail' : 'Criar conta'}</h2>
            <form onSubmit={enviar} style={{ display: 'grid', gap: '0.85rem', marginTop: '0.75rem' }}>
              <label style={{ display: 'grid', gap: '0.35rem' }}>
                <span>E-mail</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@exemplo.com"
                  autoComplete="email"
                />
              </label>
              <label style={{ display: 'grid', gap: '0.35rem' }}>
                <span>Senha</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
                />
              </label>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <button type="submit" className="principal" disabled={ocupado}>
                  {ocupado ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Criar conta'}
                </button>
                <button
                  type="button"
                  className="botao-leve"
                  disabled={ocupado}
                  onClick={() => {
                    setErro(null)
                    setAviso(null)
                    setModo((m) => (m === 'entrar' ? 'cadastrar' : 'entrar'))
                  }}
                >
                  {modo === 'entrar' ? 'Não tenho conta' : 'Já tenho conta'}
                </button>
              </div>
            </form>
            {aviso && (
              <p className="teste-certo" role="status">
                {aviso}
              </p>
            )}
            {erro && (
              <p className="erro-do-campo" role="alert">
                {erro}
              </p>
            )}
          </section>
        )}
      </main>
    </div>
  )
}
