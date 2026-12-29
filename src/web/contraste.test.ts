// As cores dos dois temas, lidas do CSS: texto a 4,5:1 e bordas de controles e de diagramas a 3:1.
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const pasta = fileURLToPath(new URL('.', import.meta.url))
const arquivos = (onde: string): string[] =>
  readdirSync(onde, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? arquivos(join(onde, d.name)) : [join(onde, d.name)]))
const estilos = arquivos(pasta).filter((a) => a.endsWith('.css'))
const base = readFileSync(join(pasta, 'estilo.css'), 'utf8')

function variaveis(seletor: string): Record<string, string> {
  const inicio = base.indexOf(`${seletor} {`)
  const bloco = base.slice(inicio, base.indexOf('\n}', inicio))
  return Object.fromEntries([...bloco.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]))
}
const claro = variaveis(':root')
const temas = { claro, escuro: { ...claro, ...variaveis(":root[data-tema='escuro']") } }

function cor(tema: Record<string, string>, nome: string): string {
  const valor = tema[nome]
  if (!valor) throw new Error(`sem a variável --${nome}`)
  const outra = /^var\(--([\w-]+)\)$/.exec(valor)
  return outra ? cor(tema, outra[1]!) : valor
}
function luz(hex: string): number {
  const h = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1)
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const contraste = (a: string, b: string) => {
  const [maior, menor] = [luz(a), luz(b)].sort((x, y) => y - x)
  return (maior! + 0.05) / (menor! + 0.05)
}

/** Texto e o fundo onde ele aparece de verdade. */
const TEXTOS: [string, string[]][] = [
  ['tinta', ['fundo', 'cartao', 'azul-claro', 'laranja-claro', 'erro-claro', 'campo']],
  ['cinza', ['fundo', 'cartao', 'azul-claro', 'campo']],
  ['azul', ['fundo', 'cartao', 'azul-claro']],
  ['azul-escuro', ['cartao', 'azul-claro']],
  ['sobre-azul', ['azul']],
  ['cartao', ['tinta']],
  ['erro', ['cartao', 'erro-claro', 'fundo']],
  ['laranja-escuro', ['laranja-claro', 'cartao']],
  ['sobre-palco', ['palco']],
  ['sobre-palco-suave', ['palco']],
  ['laranja-no-palco', ['palco']],
  ['sobre-chip', ['chip']],
  ['chatgpt-texto', ['chatgpt-fundo']],
]
/** O laranja de texto do tema claro é o do design: sobre o fundo e o cartão claro do laranja. */
const TEXTOS_DE_DESTAQUE: [string, string[]][] = [['laranja-texto', ['fundo', 'cartao']]]
/** O laranja dos títulos é texto grande. */
const GRANDES: [string, string[]][] = [['laranja', ['fundo', 'cartao']]]
/** Bordas de controles e partes de diagrama. */
const BORDAS: [string, string[]][] = [
  ['contorno', ['fundo', 'cartao']],
  ['azul', ['fundo', 'cartao']],
  ['erro', ['cartao', 'erro-claro']],
  ['laranja', ['cartao', 'fundo']],
]
/** No claro, estas continuam como no design (abaixo de 3:1); no escuro, têm de passar. */
const BORDAS_DO_ESCURO: [string, string[]][] = [
  ['borda-de-controle', ['fundo', 'cartao']],
  ['trilho', ['cartao']],
  ['traco', ['fundo', 'cartao']],
  ['borda-forte', ['cartao']],
  ['borda-do-chatgpt', ['cartao', 'fundo']],
]

const conferir = (tema: Record<string, string>, pares: [string, string[]][], minimo: number) =>
  pares.flatMap(([frente, fundos]) =>
    fundos.flatMap((fundo) => {
      const c = contraste(cor(tema, frente), cor(tema, fundo))
      return c >= minimo ? [] : [`${frente} sobre ${fundo}: ${c.toFixed(2)}`]
    }),
  )

describe('contraste', () => {
  it.each(['claro', 'escuro'] as const)('tema %s', (nome) => {
    const tema = temas[nome]
    expect(conferir(tema, [...TEXTOS, ...TEXTOS_DE_DESTAQUE], 4.5)).toEqual([])
    expect(conferir(tema, [...GRANDES, ...BORDAS, ...(nome === 'escuro' ? BORDAS_DO_ESCURO : [])], 3)).toEqual([])
  })

  it('o fundo escuro não é preto puro e os dois temas pintam diferente', () => {
    expect(cor(temas.escuro, 'fundo')).not.toBe('#000000')
    expect(luz(cor(temas.escuro, 'fundo'))).toBeLessThan(0.05)
    expect(cor(temas.claro, 'fundo')).toBe('#f5f3ee')
  })

  it('cor só em variável: nenhuma cor solta fora dos dois blocos de temas', () => {
    const soltas = [...estilos, ...arquivos(pasta).filter((a) => a.endsWith('.tsx') && !a.includes('.test.'))].flatMap((arquivo) =>
      readFileSync(arquivo, 'utf8')
        .replace(/:root(\[data-tema='escuro'\])? \{[\s\S]*?\n\}/g, '')
        .split('\n')
        .filter((l) => /#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?\b(?!-)|\brgba?\(|:\s*(white|black)\b/.test(l))
        .map((l) => `${relative(pasta, arquivo)}: ${l.trim().slice(0, 90)}`),
    )
    expect(soltas).toEqual([])
  })
})
