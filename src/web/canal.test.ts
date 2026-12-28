import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { abrirCanal, type Comando, type Estado } from './canal'
import { CanalFalso } from './canalFalso'

const estado: Estado = { t: 12, nivel: 'curioso', fixadaId: null, tocando: true, aoVivo: true }

beforeEach(() => vi.stubGlobal('BroadcastChannel', CanalFalso))
afterEach(() => {
  CanalFalso.abertos = []
  vi.unstubAllGlobals()
})

describe('o canal entre as duas janelas', () => {
  it('leva o estado para os painéis e os comandos para o vídeo', () => {
    const video = abrirCanal('aaaaaaaaaaa')
    const paineis = abrirCanal('aaaaaaaaaaa')
    const recebidos: Estado[] = []
    const comandos: Comando[] = []
    paineis.aoEstado((e) => recebidos.push(e))
    video.aoComando((c) => comandos.push(c))
    video.publicar(estado)
    paineis.comandar({ tipo: 'ola' })
    paineis.comandar({ tipo: 'nivel', nivel: 'estudante' })
    paineis.comandar({ tipo: 'fixar', cenaId: 'fv' })
    expect(recebidos).toEqual([estado])
    expect(comandos).toEqual([{ tipo: 'ola' }, { tipo: 'nivel', nivel: 'estudante' }, { tipo: 'fixar', cenaId: 'fv' }])
  })

  it('vídeos diferentes não se misturam, e lixo no canal é ignorado', () => {
    const video = abrirCanal('aaaaaaaaaaa')
    const outro = abrirCanal('bbbbbbbbbbb')
    const recebidos = vi.fn()
    outro.aoEstado(recebidos)
    video.publicar(estado)
    const mesmo = abrirCanal('aaaaaaaaaaa')
    mesmo.aoEstado(recebidos)
    mesmo.aoComando(recebidos)
    const solto = new CanalFalso('hub:paineis:aaaaaaaaaaa')
    for (const lixo of [null, 'x', { de: 'video', estado: { t: 'x' } }, { de: 'paineis', comando: { tipo: 'apagar' } }]) solto.postMessage(lixo)
    expect(recebidos).not.toHaveBeenCalled()
  })

  it('fechado, não envia mais; sem BroadcastChannel, não quebra', () => {
    const video = abrirCanal('aaaaaaaaaaa')
    const paineis = abrirCanal('aaaaaaaaaaa')
    const recebidos = vi.fn()
    paineis.aoEstado(recebidos)
    video.fechar()
    expect(() => video.publicar(estado)).not.toThrow()
    expect(recebidos).not.toHaveBeenCalled()
    vi.stubGlobal('BroadcastChannel', undefined)
    expect(() => abrirCanal('aaaaaaaaaaa').publicar(estado)).not.toThrow()
  })
})
