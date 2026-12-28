import { describe, expect, it } from 'vitest'
import { lerTranscricao } from './transcricao'

describe('lerTranscricao', () => {
  it('lê tempo em linha separada ou na mesma linha, com horas', () => {
    expect(lerTranscricao('0:48\nEle não responde!\n1:02:15 Afasta!')).toEqual({
      temTempos: true,
      falas: [
        { inicio: 48, texto: 'Ele não responde!' },
        { inicio: 3735, texto: 'Afasta!' },
      ],
    })
  })

  it('aceita texto sem tempos, uma fala por linha', () => {
    expect(lerTranscricao('Ele não responde!\r\n\r\n  Afasta!  ')).toEqual({
      temTempos: false,
      falas: [
        { inicio: null, texto: 'Ele não responde!' },
        { inicio: null, texto: 'Afasta!' },
      ],
    })
  })

  it('junta as linhas seguidas do mesmo tempo e ordena pelo tempo', () => {
    expect(lerTranscricao('1:00\ndepois\n0:05\nantes\ncontinua').falas).toEqual([
      { inicio: 5, texto: 'antes continua' },
      { inicio: 60, texto: 'depois' },
    ])
  })

  it('não perde texto escrito antes do primeiro tempo', () => {
    expect(lerTranscricao('Abertura\n0:10 oi').falas).toEqual([
      { inicio: 0, texto: 'Abertura' },
      { inicio: 10, texto: 'oi' },
    ])
  })

  it('ignora um tempo sem fala', () => {
    expect(lerTranscricao('0:01\n0:02\noi').falas).toEqual([{ inicio: 2, texto: 'oi' }])
  })

  it('devolve nenhuma fala para texto vazio', () => {
    expect(lerTranscricao(' \n ')).toEqual({ temTempos: false, falas: [] })
  })
})
