import { mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaParada } from '../shared/exemplos'
import type { Aula, Legenda } from '../shared/tipos'
import { criarAcervo } from './acervo'
import { revalidar } from './conferir'

const legenda: Legenda = {
  videoId: 'abcdefghijk',
  titulo: 'Parada cardíaca',
  duracao: 522,
  idioma: 'pt',
  temTempos: true,
  falas: [
    { inicio: 48, texto: 'hoje: fibrilação ventricular e assistolia' },
    { inicio: 500, texto: 'fim' },
  ],
}
const falando = (texto: string): Legenda => ({ ...legenda, titulo: 'Outro', falas: [{ inicio: 1, texto }] })
const aula = () => {
  const r = revalidar(aulaParada, legenda)
  if (!r.ok) throw new Error('exemplo inválido')
  return r.valor
}

let pasta: string
beforeEach(async () => void (pasta = await mkdtemp(join(tmpdir(), 'acervo-'))))
afterEach(async () => {
  vi.restoreAllMocks()
  await rm(pasta, { recursive: true, force: true })
})

describe('temas', () => {
  it('cada cena vira um tema, achado em outra legenda que fale do mesmo conceito', async () => {
    const acervo = criarAcervo(pasta)
    expect(await acervo.buscar('fibrilação ventricular')).toEqual([])
    await acervo.guardar(aula(), legenda)
    const achados = await criarAcervo(pasta).buscar('o ritmo é uma Fibrilação Ventricular')
    expect(achados[0]).toMatchObject({ titulo: 'Fibrilação ventricular', videoId: legenda.videoId })
    expect(achados[0]!.outroJeito).toEqual(aulaParada.cenas[1]!.outroJeito)
    expect(achados[0]!.cartoes.length).toBeGreaterThan(0)
    expect(await acervo.buscar('receita de bolo de cenoura')).toEqual([])
  })

  it('guardar a mesma aula de novo não duplica os temas', async () => {
    const acervo = criarAcervo(pasta)
    await acervo.guardar(aula(), legenda)
    const antes = JSON.parse(await readFile(join(pasta, 'temas.json'), 'utf8')).length
    await acervo.guardar(aula(), { ...legenda, videoId: 'zzzzzzzzzzz' })
    expect(JSON.parse(await readFile(join(pasta, 'temas.json'), 'utf8'))).toHaveLength(antes)
  })

  it('arquivo corrompido vira acervo vazio e é copiado antes de ser trocado', async () => {
    await writeFile(join(pasta, 'temas.json'), '{lixo')
    const acervo = criarAcervo(pasta)
    expect(await acervo.buscar('assistolia')).toEqual([])
    await acervo.guardar(aula(), legenda)
    expect((await acervo.buscar('assistolia')).length).toBeGreaterThan(0)
    const copia = (await readdir(pasta)).find((n) => n.startsWith('temas.json.corrompido'))!
    expect(await readFile(join(pasta, copia), 'utf8')).toBe('{lixo')
  })

  it('tema estragado ou grande demais é ignorado sem derrubar os outros, e nada vai para o log', async () => {
    const aviso = vi.spyOn(console, 'warn')
    const registro = vi.spyOn(console, 'log')
    const acervo = criarAcervo(pasta)
    await acervo.guardar(aula(), legenda)
    const temas = JSON.parse(await readFile(join(pasta, 'temas.json'), 'utf8'))
    const fv = temas.find((t: any) => t.titulo === 'Fibrilação ventricular')
    fv.titulo = 'SEGREDO '.repeat(100)
    await writeFile(join(pasta, 'temas.json'), JSON.stringify([...temas, { id: 1 }, null]))
    const achados = await acervo.buscar('fibrilação ventricular assistolia')
    expect(achados.length).toBeGreaterThan(0)
    expect(achados.every((t) => !t.titulo.startsWith('SEGREDO'))).toBe(true)
    expect(aviso).not.toHaveBeenCalled()
    expect(registro).not.toHaveBeenCalled()
  })
})

describe('aula pronta', () => {
  it('a mesma legenda com o mesmo provedor é reaproveitada; outra legenda ou outro provedor, não', async () => {
    const acervo = criarAcervo(pasta)
    expect(await acervo.aulaPronta(legenda, 'claude')).toBeNull()
    await acervo.guardarAula(legenda, 'claude', aula())
    expect(await criarAcervo(pasta).aulaPronta(legenda, 'claude')).toEqual(aula())
    expect(await acervo.aulaPronta(legenda, 'openai')).toBeNull()
    expect(await acervo.aulaPronta(falando('assistolia'), 'claude')).toBeNull()
  })

  it('mudou o pedido ou o formato: a aula antiga não é reaproveitada', async () => {
    await criarAcervo(pasta, 'pedido 1').guardarAula(legenda, 'claude', aula())
    expect(await criarAcervo(pasta, 'pedido 1').aulaPronta(legenda, 'claude')).not.toBeNull()
    expect(await criarAcervo(pasta, 'pedido 2').aulaPronta(legenda, 'claude')).toBeNull()
  })

  it.each([
    ['lixo', () => '{lixo'],
    ['fora do formato', () => '{"cenas": []}'],
    ['cena depois do fim do vídeo', (a: Aula) => JSON.stringify({ ...a, cenas: a.cenas.map((c) => ({ ...c, inicio: 9000, fim: 9100 })) })],
    ['texto em branco', (a: Aula) => JSON.stringify({ ...a, resumo: { curioso: '', estudante: '' } })],
  ])('guardada estragada (%s) passa pela mesma conferência e é recusada', async (_, estragar) => {
    const acervo = criarAcervo(pasta)
    await acervo.guardarAula(legenda, 'claude', aula())
    const nome = (await readdir(join(pasta, 'aulas')))[0]!
    await writeFile(join(pasta, 'aulas', nome), estragar(aula()))
    expect(await acervo.aulaPronta(legenda, 'claude')).toBeNull()
  })
})

describe('uso', () => {
  it('cada aula registra os tokens e quantos temas foram enviados e usados, sem texto do vídeo', async () => {
    const acervo = criarAcervo(pasta)
    await acervo.registrarUso({ provedor: 'claude', ok: true, entrada: 10, saida: 20, temasEnviados: 2, temasUsados: 1 })
    const linha = JSON.parse((await readFile(join(pasta, 'uso.jsonl'), 'utf8')).trim())
    expect(linha).toMatchObject({ entrada: 10, saida: 20, temasEnviados: 2, temasUsados: 1 })
  })
})

describe('acervo: cuidados', () => {
  const temas = async () => JSON.parse(await readFile(join(pasta, 'temas.json'), 'utf8')) as any[]

  it('o tema guarda a área e um resumo curto', async () => {
    await criarAcervo(pasta).guardar(aula(), legenda)
    for (const t of await temas()) {
      expect(t.materia).toBe('saude')
      expect(t.resumo.length).toBeGreaterThan(0)
      expect(t.resumo.length).toBeLessThanOrEqual(200)
    }
  })

  it('esquecer um vídeo tira os temas e as aulas prontas dele, e só dele', async () => {
    const acervo = criarAcervo(pasta)
    const outra = { ...legenda, videoId: 'zzzzzzzzzzz' }
    await acervo.guardar(aula(), legenda)
    await acervo.guardarAula(legenda, 'claude', aula())
    await acervo.guardarAula(outra, 'claude', aula())
    await acervo.esquecerVideo(legenda.videoId)
    expect(await temas()).toEqual([])
    expect(await acervo.aulaPronta(legenda, 'claude')).toBeNull()
    expect(await acervo.aulaPronta(outra, 'claude')).not.toBeNull()
  })

  it('entrada inválida num arquivo legível é copiada antes de gravar', async () => {
    const acervo = criarAcervo(pasta)
    await acervo.guardar(aula(), legenda)
    const texto = JSON.stringify([...(await temas()), { id: 1 }])
    await writeFile(join(pasta, 'temas.json'), texto)
    await acervo.guardar(aula(), legenda)
    const copia = (await readdir(pasta)).find((n) => n.startsWith('temas.json.corrompido'))!
    expect(await readFile(join(pasta, copia), 'utf8')).toBe(texto)
  })

  it('gravações ao mesmo tempo não apagam os temas umas das outras', async () => {
    const acervo = criarAcervo(pasta)
    const com = (titulo: string, videoId: string) => {
      const a = aula()
      const cena = { ...a.cenas[0]!, titulo: { curioso: titulo, estudante: titulo }, outroJeito: { curioso: titulo, estudante: titulo } }
      return acervo.guardar({ ...a, cenas: [cena] }, { ...legenda, videoId })
    }
    await Promise.all(Array.from({ length: 8 }, (_, i) => com(`Conceito ${i}`, `video-${i}aaaa`)))
    expect(await temas()).toHaveLength(8)
  })

  it('guarda no máximo 200 aulas prontas; a mais antiga sai', async () => {
    await mkdir(join(pasta, 'aulas'), { recursive: true })
    for (let i = 0; i < 200; i++) {
      const caminho = join(pasta, 'aulas', `aaaaaaaaaaa-${i}.json`)
      await writeFile(caminho, '{}')
      await utimes(caminho, new Date(2000, 0, 1, 0, i), new Date(2000, 0, 1, 0, i))
    }
    await criarAcervo(pasta).guardarAula(legenda, 'claude', aula())
    const nomes = await readdir(join(pasta, 'aulas'))
    expect(nomes).toHaveLength(200)
    expect(nomes).not.toContain('aaaaaaaaaaa-0.json')
  }, 20_000)
})

describe('refazer', () => {
  it('troca o tema de mesmo id, mesmo vindo de outro vídeo', async () => {
    const acervo = criarAcervo(pasta)
    await acervo.guardar(aula(), legenda)
    const nova = aula()
    nova.cenas = nova.cenas.map((c) => ({ ...c, outroJeito: { curioso: 'novo', estudante: `novo ${c.id}` } }))
    await acervo.guardar(nova, { ...legenda, videoId: 'zzzzzzzzzzz' }, { substituir: true })
    const temas = JSON.parse(await readFile(join(pasta, 'temas.json'), 'utf8')) as { videoId: string; outroJeito: { curioso: string } }[]
    expect(temas).toHaveLength(nova.cenas.length)
    expect(temas.every((t) => t.videoId === 'zzzzzzzzzzz' && t.outroJeito.curioso === 'novo')).toBe(true)
  })
})
