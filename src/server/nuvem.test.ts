import { request } from 'node:http'
import { describe, expect, it } from 'vitest'
import { criarApp } from './app'
import { criarConexoesNuvem } from './conexoes'

const CHAVE_CLAUDE = 'sk-ant-api03-exemplo-chave-valida-1234567890'
const CHAVE_OPENAI = 'sk-proj-exemplo-chave-valida-1234567890'

function pedirComHost(port: number, path: string, headers: Record<string, string>) {
  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method: 'GET', headers }, (res) => {
      let body = ''
      res.on('data', (chunk) => (body += chunk))
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }))
    })
    req.on('error', reject)
    req.end()
  })
}

describe('modo nuvem (Vercel)', () => {
  it('criarConexoesNuvem lista e testa chaves sem tocar o disco', async () => {
    const cx = criarConexoesNuvem(
      { ativa: 'claude', claude: CHAVE_CLAUDE, youtube: 'AIzaSyExemploChaveYoutube123456' },
      { claude: async () => {}, openai: async () => {} },
    )
    expect(await cx.listar()).toEqual([{ provedor: 'claude', modo: 'chave', final: '7890', ativa: true }])
    expect(await cx.testar('claude')).toEqual({ ok: true, valor: null })
    expect(await cx.testar('openai')).toEqual({ ok: false, erro: 'sem-acesso' })
    expect(await cx.chaveYoutube()).toBe('AIzaSyExemploChaveYoutube123456')
    expect((await cx.chamarAtiva())?.provedor).toBe('claude')
  })

  it('app em nuvem aceita host remoto com mesma origem e recusa origem de fora', async () => {
    const app = criarApp({ nuvem: true, site: null })
    const server = await new Promise<import('node:http').Server>((ok) => {
      const s = app.listen(0, '127.0.0.1', () => ok(s))
    })
    try {
      const { port } = server.address() as { port: number }

      const r1 = await pedirComHost(port, '/api/conexoes', {
        host: 'hub-de-ensino.vercel.app',
        origin: 'https://hub-de-ensino.vercel.app',
        'x-hub-provedor': 'openai',
        'x-hub-openai': CHAVE_OPENAI,
      })
      expect(r1.status).toBe(200)
      expect(JSON.parse(r1.body)).toEqual([{ provedor: 'openai', modo: 'chave', final: '7890', ativa: true }])

      const r2 = await pedirComHost(port, '/api/conexoes', {
        host: 'hub-de-ensino.vercel.app',
        origin: 'https://outro-site.evil',
      })
      expect(r2.status).toBe(403)
    } finally {
      server.close()
    }
  })
})
