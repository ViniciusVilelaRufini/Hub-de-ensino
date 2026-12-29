// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { videoPronto } from '../../shared/aulaPronta'
import { aulaParada } from '../../shared/exemplos'
import { guardados, type Guardado } from '../guardados'
import { memoria } from '../memoria'
import type { PropsDoPlayer } from '../partes/Player'
import { registroDoVideo } from '../registroPronto'
import { Assistir } from './Assistir'

const ID = 'abcdefghijk'
const [, fv, massagem] = aulaParada.cenas

let agora = 0
let player: PropsDoPlayer
let montagens = 0
const controle = {
  tempo: () => agora,
  duracao: () => 522,
  irPara: vi.fn((s: number) => void (agora = s)),
  tocar: vi.fn(() => player.aoEstado('tocando')),
  pausar: vi.fn(() => player.aoEstado('pausado')),
}
function PlayerFalso(props: PropsDoPlayer) {
  player = props
  return (
    <div data-testid="player" ref={(el) => void (el && montagens++)} />
  )
}

const registro = (mudancas: Partial<Guardado> = {}): Guardado => ({
  legenda: { videoId: ID, titulo: 'Parada no pronto-socorro', duracao: 522, idioma: 'pt', temTempos: true, falas: [] },
  aula: aulaParada,
  nivel: 'curioso',
  momento: 'ao-vivo',
  parouEm: 0,
  terminou: false,
  respostas: {},
  momentos: [],
  provedor: 'claude',
  atualizadoEm: '2026-12-28T10:00:00.000Z',
  ...mudancas,
})

function abrir(mudancas: Partial<Guardado> = {}, busca = '') {
  guardados.salvar(registro(mudancas))
  const tela = render(<Assistir videoId={ID} busca={busca} Player={PlayerFalso} />)
  act(() => player.aoPronto(controle))
  return tela
}

const botao = (nome: string | RegExp) => screen.getByRole('button', { name: nome })
const clicar = (nome: string | RegExp) => fireEvent.click(botao(nome))
const passar = (ms: number) => {
  for (let i = 0; i < ms; i += 250) act(() => void vi.advanceTimersByTime(250))
}
const estado = (e: 'tocando' | 'pausado' | 'fim') => act(() => player.aoEstado(e))
/** O vídeo está tocando no segundo `t`. */
const noSegundo = (t: number) => {
  agora = t
  estado('tocando')
  passar(250)
}
const titulo = () => screen.queryByRole('heading', { level: 3 })?.textContent
const salvo = () => guardados.ler(ID)!

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  agora = 0
  montagens = 0
  vi.clearAllMocks()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('Assistir', () => {
  it('a cena muda conforme o tempo do player, inclusive ao voltar', () => {
    abrir()
    noSegundo(140)
    expect(titulo()).toBe(fv!.titulo.curioso)
    noSegundo(60)
    expect(titulo()).toBe(aulaParada.cenas[0]!.titulo.curioso)
  })

  it('o marcador e a barra mandam o player para o ponto', () => {
    abrir()
    clicar(/Ir para 2:15/)
    expect(controle.irPara).toHaveBeenLastCalledWith(135)
    expect(titulo()).toBe(fv!.titulo.curioso)
    fireEvent.change(screen.getByRole('slider', { name: 'Tempo do vídeo' }), { target: { value: '320' } })
    expect(controle.irPara).toHaveBeenLastCalledWith(320)
  })

  it('o botão toca e pausa o player, e o espaço também, fora de controles', () => {
    abrir()
    clicar('Tocar')
    expect(controle.tocar).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(document.body, { code: 'Space', key: ' ' })
    // Um evento sem elemento como alvo também vale, em vez de derrubar o ouvinte.
    fireEvent.keyDown(document, { code: 'Space', key: ' ' })
    expect(controle.tocar).toHaveBeenCalledTimes(2)
    estado('pausado')
    fireEvent.keyDown(botao('Tocar'), { code: 'Space', key: ' ' })
    fireEvent.keyDown(screen.getByRole('slider'), { code: 'Space', key: ' ' })
    expect(controle.tocar).toHaveBeenCalledTimes(2)
  })

  it('Fixar segura a cena; "Não entendi" também fixa', () => {
    abrir()
    noSegundo(140)
    clicar('Não entendi')
    noSegundo(320)
    expect(titulo()).toBe(fv!.titulo.curioso)
    expect(screen.getByText(/Fixado em 2:15/)).toBeTruthy()
    clicar('Soltar')
    expect(titulo()).toBe(aulaParada.cenas[3]!.titulo.curioso)
  })

  it('trocar para Curioso com cena só de Estudante fixada não esvazia o painel', () => {
    abrir({ nivel: 'estudante' })
    noSegundo(230)
    clicar('Fixar')
    noSegundo(10)
    expect(titulo()).toBe(massagem!.titulo.estudante)
    clicar('Curioso')
    expect(titulo()).toBe(fv!.titulo.curioso)
  })

  it('no trecho quieto avisa', () => {
    abrir()
    noSegundo(200)
    expect(screen.getByText(/Nada novo neste trecho/)).toBeTruthy()
  })

  it('tocando, o diagrama se constrói; pausado congela; pulo mostra o final', () => {
    const { container } = abrir()
    noSegundo(134)
    noSegundo(135.2)
    expect(container.querySelector('.parte.espera')).toBeTruthy()
    estado('pausado')
    expect(container.querySelector('.quadro.parado')).toBeTruthy()
    agora = 310
    passar(250)
    expect(container.querySelector('.parte.espera')).toBeNull()
  })

  it('mostra os artigos da cena, com o aviso de que se leu só o resumo', () => {
    const fontes = [{ id: 'a1', titulo: 'Uma revisão', revista: 'Revista', ano: 2025, url: 'https://doi.org/10.1/1', tipo: 'revisao-sistematica' as const }]
    abrir({ aula: { ...aulaParada, fontes, cenas: aulaParada.cenas.map((c) => ({ ...c, fonteIds: ['a1'] })) }, parouEm: fv!.inicio! + 5 })
    expect(screen.getByText('Baseado em 1 artigo')).toBeTruthy()
    const link = screen.getByRole('link', { name: 'Uma revisão' })
    expect([link.getAttribute('href'), link.getAttribute('target'), link.getAttribute('rel')]).toEqual(['https://doi.org/10.1/1', '_blank', 'noopener noreferrer'])
    expect(screen.getByText('Revista · 2025 · Revisão sistemática')).toBeTruthy()
    expect(screen.getByText(/com base no resumo/i)).toBeTruthy()
  })

  it('abrir os artigos fixa a cena, como o "Não entendi"', () => {
    const fontes = [{ id: 'a1', titulo: 'Uma revisão', revista: 'Revista', ano: 2025, url: 'https://doi.org/10.1/1', tipo: 'revisao' as const }]
    abrir({ aula: { ...aulaParada, fontes, cenas: aulaParada.cenas.map((c) => ({ ...c, fonteIds: ['a1'] })) } })
    noSegundo(140)
    fireEvent.click(screen.getByText('Baseado em 1 artigo'))
    noSegundo(320)
    expect(titulo()).toBe(fv!.titulo.curioso)
    expect(screen.getByText(/Fixado em 2:15/)).toBeTruthy()
    expect(document.querySelector<HTMLDetailsElement>('details.fontes')!.open).toBe(true)
  })

  describe('abrir no meio, com o vídeo parado, mostra o estado final', () => {
    const esperando = () => document.querySelectorAll('.parte.espera, .mapa .brota').length

    it.each([
      ['de onde parou', { parouEm: fv!.inicio! + 5 }, ''],
      ['por ?t=', {}, `?t=${fv!.inicio! + 5}`],
    ])('%s; "Ver de novo" ainda repete', (_, mudancas, busca) => {
      abrir(mudancas, busca)
      expect(screen.getAllByRole('figure').length).toBeGreaterThan(0)
      expect(esperando()).toBe(0)
      fireEvent.click(screen.getByRole('button', { name: 'Ver de novo' }))
      expect(esperando()).toBeGreaterThan(0)
      passar(4000)
      expect(esperando()).toBe(0)
    })

    it.each([
      ['"No final" para "Ao vivo"', 'No final', 'Ao vivo'],
    ])('voltando de %s', (_, ir, voltar) => {
      abrir()
      noSegundo(fv!.inicio! - 2)
      clicar(ir)
      // O vídeo segue normalmente até a cena seguinte: não é um salto.
      for (let i = 0; i < 16; i++) {
        agora += 0.25
        passar(250)
      }
      estado('pausado')
      clicar(voltar)
      expect(screen.getAllByRole('figure').length).toBeGreaterThan(0)
      expect(esperando()).toBe(0)
    })
  })

  it('"No final" esconde os painéis; o fim leva à revisão', () => {
    window.history.replaceState(null, '', `/assistir/${ID}`)
    abrir()
    noSegundo(140)
    clicar('No final')
    expect(screen.queryByRole('complementary')).toBeNull()
    expect(salvo().momento).toBe('no-final')
    estado('fim')
    expect(window.location.pathname).toBe(`/revisao/${ID}`)
    expect(salvo()).toMatchObject({ terminou: true, parouEm: 522 })
  })

  it('no fim, quem explora um desenho fixado não é levado embora, nem ao soltar depois', () => {
    window.history.replaceState(null, '', `/assistir/${ID}`)
    abrir()
    noSegundo(140)
    clicar('Fixar')
    estado('fim')
    expect(window.location.pathname).toBe(`/assistir/${ID}`)
    expect(salvo().terminou).toBe(true)
    clicar(/Soltar|Voltar ao vídeo|Seguir/)
    passar(1000)
    expect(window.location.pathname).toBe(`/assistir/${ID}`)
  })

  it('fixado e solto antes do fim, ou com os painéis escondidos, o fim leva à revisão', () => {
    for (const mudar of [() => clicar(/Soltar|Voltar ao vídeo|Seguir/), () => clicar('No final')]) {
      window.history.replaceState(null, '', `/assistir/${ID}`)
      const { unmount } = abrir()
      noSegundo(140)
      clicar('Fixar')
      mudar()
      estado('fim')
      expect(window.location.pathname).toBe(`/revisao/${ID}`)
      unmount()
    }
  })

  it('chegar ao fim põe os cartões do vídeo na memória; assistir sem chegar, não', () => {
    abrir()
    estado('tocando')
    estado('pausado')
    expect(memoria.listar()).toEqual([])
    estado('fim')
    expect(memoria.listar().length).toBeGreaterThan(0)
    expect(memoria.listar().every((c) => c.videoId === ID)).toBe(true)
  })

  it('no fim do vídeo, quem está escrevendo uma anotação não é levado embora', () => {
    window.history.replaceState(null, '', `/assistir/${ID}`)
    abrir()
    noSegundo(140)
    clicar('Salvar momento')
    act(() => screen.getByRole('textbox', { name: 'Anotação (opcional)' }).focus())
    estado('fim')
    expect(window.location.pathname).toBe(`/assistir/${ID}`)
    expect(screen.getByRole('link', { name: 'Resumo e mapa completo' })).toBeTruthy()
  })

  it('sem espaço no navegador, o momento salvo continua na aba para a revisão', () => {
    const { unmount } = abrir()
    noSegundo(140)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('cheio', 'QuotaExceededError')
    })
    clicar('Salvar momento')
    unmount()
    expect(registroDoVideo(ID)!.momentos).toHaveLength(1)
    expect(salvo().momentos).toHaveLength(0)
    vi.mocked(Storage.prototype.setItem).mockRestore()
    // Liberado o espaço, a próxima gravação leva tudo para o navegador.
    render(<Assistir videoId={ID} busca="" Player={PlayerFalso} />).unmount()
    expect(salvo().momentos).toHaveLength(1)
    expect(registroDoVideo(ID)).toEqual(salvo())
  })

  it('a revisão pode ser aberta antes do fim', () => {
    abrir()
    noSegundo(60)
    expect(screen.getByRole('link', { name: 'Resumo e mapa completo' }).getAttribute('href')).toBe(`/revisao/${ID}`)
  })

  it('aula sem tempos avisa e mostra o resumo e o mapa completo', () => {
    const semTempos = { ...aulaParada, cenas: aulaParada.cenas.map((c) => ({ ...c, inicio: null, fim: null })) }
    abrir({ aula: semTempos })
    noSegundo(140)
    expect(screen.getByText(/não tem tempos/)).toBeTruthy()
    expect(screen.getByText(aulaParada.resumo.curioso)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Fixar' })).toBeNull()
  })

  it.each([
    [100, /indisponível/],
    [101, /não deixa tocar o vídeo fora do YouTube/],
    [150, /não deixa tocar o vídeo fora do YouTube/],
    [153, /não informou de onde/],
    [2, /não conseguiu tocar/],
    [5, /não conseguiu tocar/],
    [0, /player do YouTube não carregou/],
  ])('erro %i: explica o que houve e o que fazer', (codigo, mensagem) => {
    abrir()
    act(() => player.aoErro(codigo))
    expect(screen.getByRole('alert').textContent).toMatch(mensagem)
    expect(screen.queryByTestId('player')).toBeNull()
    clicar('Tentar de novo')
    expect(screen.getByTestId('player')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('começa de onde parou; ?t= tem prioridade', () => {
    abrir({ parouEm: 140 })
    expect(player.inicio).toBe(140)
    expect(titulo()).toBe(fv!.titulo.curioso)
    cleanup()
    abrir({ parouEm: 140 }, '?t=320')
    expect(player.inicio).toBe(320)
  })

  it('vídeo terminado recomeça do início', () => {
    abrir({ parouEm: 521, terminou: true })
    expect(player.inicio).toBe(0)
  })

  it('guarda o ponto a cada 5 segundos e ao sair', () => {
    const { unmount } = abrir()
    noSegundo(70)
    passar(5000)
    expect(salvo().parouEm).toBe(70)
    agora = 71
    passar(250)
    unmount()
    expect(salvo().parouEm).toBe(71)
  })

  it('avisa quando não dá para guardar', () => {
    abrir()
    vi.spyOn(guardados, 'salvar').mockReturnValue(false)
    noSegundo(70)
    passar(5000)
    expect(screen.getByText(/Não deu para guardar/)).toBeTruthy()
  })

  it('Salvar momento guarda tempo e cena sem pausar, com anotação, edição e exclusão', () => {
    abrir()
    noSegundo(140)
    clicar('Salvar momento')
    expect(controle.pausar).not.toHaveBeenCalled()
    expect(salvo().momentos).toMatchObject([{ t: 140, cenaId: 'fv', nota: '' }])
    expect(screen.getByText('Momento salvo em 2:20.')).toBeTruthy()

    fireEvent.change(screen.getByRole('textbox', { name: 'Anotação (opcional)' }), { target: { value: 'rever isto' } })
    clicar('Guardar anotação')
    expect(salvo().momentos[0]!.nota).toBe('rever isto')

    noSegundo(20)
    clicar('Ir para o momento de 2:20')
    expect(controle.irPara).toHaveBeenLastCalledWith(140)

    clicar('Editar')
    fireEvent.change(screen.getByRole('textbox', { name: 'Anotação (opcional)' }), { target: { value: 'outra' } })
    clicar('Guardar anotação')
    expect(salvo().momentos[0]!.nota).toBe('outra')

    clicar('Apagar')
    clicar('Confirmar exclusão')
    expect(salvo().momentos).toEqual([])
  })

  it('a aula pronta abre sem nada guardado, com o crédito, e é guardada', () => {
    const { unmount } = render(<Assistir videoId={videoPronto.id} busca="" Player={PlayerFalso} />)
    act(() => player.aoPronto(controle))
    expect(screen.getByText(/geo ilustrada/)).toBeTruthy()
    unmount()
    expect(guardados.ler(videoPronto.id)).toBeTruthy()
  })

  it('mostra o assunto identificado, sem seletor de área', () => {
    abrir()
    expect(screen.getByText('Assunto identificado: Saúde')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Saúde/ })).toBeNull()
  })

  it('vídeo sem aula avisa e leva de volta, sem player', () => {
    render(<Assistir videoId="zzzzzzzzzzz" busca="" Player={PlayerFalso} />)
    expect(screen.getByRole('heading').textContent).toBe('Este vídeo ainda não tem aula')
    expect(screen.getByRole('link').getAttribute('href')).toBe('/')
    expect(screen.queryByTestId('player')).toBeNull()
  })

  it('um pulo antes de o player ficar pronto é aplicado quando ele fica', () => {
    guardados.salvar(registro())
    render(<Assistir videoId={ID} busca="" Player={PlayerFalso} />)
    clicar(/Ir para 2:15/)
    expect(controle.irPara).not.toHaveBeenCalled()
    act(() => player.aoPronto(controle))
    expect(controle.irPara).toHaveBeenCalledExactlyOnceWith(135)
    passar(5000)
    expect(salvo().parouEm).toBe(135)
  })

  it('outra aba não perde o que foi guardado nesta, e vice-versa', () => {
    const outra = { id: 'x', t: 9, cenaId: null, nota: 'da outra aba', criadoEm: '2026-12-28T10:00:00.000Z' }
    abrir()
    guardados.salvar(registro({ momentos: [outra], parouEm: 300, nivel: 'estudante' }))
    // Aba parada: não escreve nada.
    passar(10_000)
    expect(salvo()).toMatchObject({ parouEm: 300, nivel: 'estudante', momentos: [outra] })
    noSegundo(140)
    clicar('Salvar momento')
    expect(salvo().momentos.map((m) => m.t)).toEqual([9, 140])
    expect(salvo().nivel).toBe('estudante')
    clicar('Apagar')
    clicar('Confirmar exclusão')
    expect(salvo().momentos).toEqual([outra])
  })

  it('a aula pronta vem do código, não da cópia guardada, e o que é da pessoa fica', () => {
    guardados.salvar(
      registro({
        legenda: { ...registro().legenda, videoId: videoPronto.id },
        nivel: 'estudante',
        aula: aulaParada,
      }),
    )
    render(<Assistir videoId={videoPronto.id} busca="" Player={PlayerFalso} />)
    expect(screen.queryByText('Assunto identificado: Saúde')).toBeNull()
    expect(botao('Estudante').getAttribute('aria-pressed')).toBe('true')
  })

  it('a anotação digitada fica guardada ao salvar outro momento ou sair', () => {
    const { unmount } = abrir()
    noSegundo(140)
    clicar('Salvar momento')
    const campo = () => screen.getByRole('textbox', { name: 'Anotação (opcional)' })
    fireEvent.change(campo(), { target: { value: 'primeira' } })
    noSegundo(150)
    clicar('Salvar momento')
    expect(salvo().momentos.map((m) => m.nota)).toEqual(['primeira', ''])
    fireEvent.change(campo(), { target: { value: ' segunda ' } })
    fireEvent.blur(campo())
    expect(salvo().momentos[1]!.nota).toBe('segunda')
    fireEvent.change(campo(), { target: { value: 'terceira' } })
    unmount()
    expect(salvo().momentos[1]!.nota).toBe('terceira')
  })

  it.each(['', '%20', 'abc', '-3', 'Infinity', '1e999'])('?t=%s não vale: segue de onde parou', (valor) => {
    abrir({ parouEm: 140 }, `?t=${valor}`)
    expect(player.inicio).toBe(140)
  })

  it('aula sem cenas avisa que não há o que acompanhar e mostra o resumo', () => {
    abrir({ aula: { ...aulaParada, cenas: [] } })
    noSegundo(10)
    expect(screen.getByText(/Não há o que acompanhar/)).toBeTruthy()
    expect(screen.getByText(aulaParada.resumo.curioso)).toBeTruthy()
    expect(screen.queryByText(/O primeiro assunto aparece/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Resumo e mapa completo' })).toBeNull()
  })

  it('a anotação enviada é aparada, e a de só espaços não fica', () => {
    abrir()
    noSegundo(140)
    clicar('Salvar momento')
    const campo = () => screen.getByRole('textbox', { name: 'Anotação (opcional)' })
    fireEvent.change(campo(), { target: { value: '  com espaços  ' } })
    fireEvent.submit(campo().closest('form')!)
    expect(salvo().momentos[0]!.nota).toBe('com espaços')
    clicar('Editar')
    fireEvent.change(campo(), { target: { value: '    ' } })
    fireEvent.submit(campo().closest('form')!)
    expect(salvo().momentos[0]!.nota).toBe('')
  })
})

describe('cartões no fim, escrevendo', () => {
  it('se não deu para guardar, avisa sem levar a pessoa embora', () => {
    abrir()
    noSegundo(140)
    clicar('Salvar momento')
    act(() => screen.getByRole('textbox', { name: 'Anotação (opcional)' }).focus())
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('cheio', 'QuotaExceededError')
    })
    estado('fim')
    expect(screen.getByText(/os cartões/)).toBeTruthy()
    vi.mocked(Storage.prototype.setItem).mockRestore()
  })
})

describe('Tirar dúvida durante o vídeo', () => {
  it('pausa só se estava tocando, e a barra de espaço no campo não toca', () => {
    abrir()
    const campo = screen.getByRole('textbox', { name: 'Tirar dúvida' })
    fireEvent.focus(campo)
    expect(controle.pausar).not.toHaveBeenCalled()
    noSegundo(50)
    fireEvent.focus(campo)
    expect(controle.pausar).toHaveBeenCalledOnce()
    fireEvent.keyDown(campo, { code: 'Space' })
    expect(controle.tocar).not.toHaveBeenCalled()
    clicar('Continuar o vídeo')
    expect(controle.tocar).toHaveBeenCalledOnce()
  })
})
