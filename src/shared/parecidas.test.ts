import { describe, expect, it } from 'vitest'
import { parecidas, sobre } from './parecidas'
import type { RespostaSalva } from './tipos'

const salva = (pergunta: string, videoId?: string, titulo = 'Título'): RespostaSalva => ({
  id: pergunta + videoId,
  pergunta,
  guardadaEm: '2026-12-28T10:00:00.000Z',
  resposta: { titulo, videoId } as never,
})

describe('respostas parecidas', () => {
  const salvas = [salva('como funciona o juro composto?'), salva('quem foi Tiradentes?', 'v1'), salva('o que é juro composto', 'v2')]

  it('oferece as que perguntam quase o mesmo, as deste vídeo primeiro', () => {
    expect(parecidas(salvas, 'me explica juros compostos', 'v2').map((s) => s.resposta.videoId)).toEqual(['v2', undefined])
    expect(parecidas(salvas, 'quando foi a proclamação da república?', null)).toEqual([])
    // Só com palavras que não dizem o assunto, não há o que comparar.
    expect(parecidas(salvas, 'por que isso?', 'v1')).toEqual([])
  })

  it('a busca do hub acha por uma palavra, na pergunta ou no título, sem repetir', () => {
    const duas = [salva('o que ele fez?', 'v1', 'Tiradentes'), salva('o que ele fez?', 'v2', 'Tiradentes')]
    expect(sobre(duas, 'Tiradentes')).toHaveLength(1)
    expect(sobre(salvas, 'fotossíntese')).toEqual([])
  })
})
