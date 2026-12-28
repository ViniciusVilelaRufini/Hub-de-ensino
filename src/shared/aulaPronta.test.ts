import { describe, expect, it } from 'vitest'
import { aulaPronta, videoPronto } from './aulaPronta'
import { validarAula } from './validar'

describe('aula pronta', () => {
  it('passa por validarAula sem precisar de nenhum ajuste', () => {
    const r = validarAula(aulaPronta, { duracao: videoPronto.duracao, temTempos: true })
    expect(r).toEqual({ ok: true, valor: aulaPronta })
  })

  it('tem de 5 a 7 cenas, os dois níveis, diagramas variados e material de revisão', () => {
    expect(aulaPronta.cenas.length).toBeGreaterThanOrEqual(5)
    expect(aulaPronta.cenas.length).toBeLessThanOrEqual(7)
    const tipos = new Set(aulaPronta.cenas.flatMap((c) => [c.diagrama.curioso?.tipo, c.diagrama.estudante?.tipo]))
    expect(tipos.size).toBeGreaterThanOrEqual(4)
    expect(aulaPronta.fontes).toEqual([])
    for (const parte of [aulaPronta.perguntas, aulaPronta.glossario, aulaPronta.cartoes, aulaPronta.mapa.ramos])
      expect(parte.length).toBeGreaterThan(0)
  })

  it('aponta para o vídeo, com título e canal para o crédito', () => {
    expect(videoPronto).toMatchObject({ id: 'neP2J172XDs', canal: 'geo ilustrada', duracao: 479 })
  })
})
