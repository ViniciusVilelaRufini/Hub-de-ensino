import { describe, expect, it } from 'vitest'
import { pedidoSobreOVideo } from './pedidoSobreOVideo'

describe('"não entendi o vídeo" é a aula inteira', () => {
  it.each(['não entendi o vídeo', 'não entendi a aula', 'não entendi esse vídeo'])('%s', (q) => expect(pedidoSobreOVideo(q)).toBe('resumo'))
  it.each(['não entendi essa parte', 'não entendi essa parte do vídeo', 'não entendi isso'])('%s', (q) => expect(pedidoSobreOVideo(q)).toBe('parte'))
})
