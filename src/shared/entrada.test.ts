import { describe, expect, it } from 'vitest'
import { lerEntrada } from './entrada'

describe('lerEntrada', () => {
  it.each(['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtu.be/dQw4w9WgXcQ', '  https://youtube.com/shorts/dQw4w9WgXcQ  '])('vídeo: %s', (t) => {
    expect(lerEntrada(t)).toEqual({ tipo: 'video', videoId: 'dQw4w9WgXcQ' })
  })
  it.each(['https://vimeo.com/123', 'www.exemplo.com', 'exemplo.com.br/aula', 'https://www.youtube.com/@canal'])('link que não é de vídeo: %s', (t) => {
    expect(lerEntrada(t)).toEqual({ tipo: 'link-invalido' })
  })
  it.each(['fotossíntese', 'electricity', 'o que é inflação?', 'Revolução Francesa de 1789', 'raiz de 2.5', 'e.g. verbos', 'node.js para iniciantes'])(
    'pesquisa: %s',
    (t) => {
      expect(lerEntrada(`  ${t} `)).toEqual({ tipo: 'pesquisa', texto: t })
    },
  )
  it.each(['ASP.NET', 'Socket.io'])('nome com ponto é assunto: %s', (t) => {
    expect(lerEntrada(t)).toEqual({ tipo: 'pesquisa', texto: t })
  })
  it('vazio é uma pesquisa vazia', () => {
    expect(lerEntrada('   ')).toEqual({ tipo: 'pesquisa', texto: '' })
  })
})
