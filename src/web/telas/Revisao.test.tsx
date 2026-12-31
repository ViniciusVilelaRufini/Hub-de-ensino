// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { videoPronto } from '../../shared/aulaPronta'
import { aulaParabola, aulaParada } from '../../shared/exemplos'
import { App } from '../App'
import { guardados, type Guardado } from '../guardados'

const ID = 'rrrrrrrrrrr'
const [primeira] = aulaParada.cenas
const soEstudante = aulaParada.cenas.find((c) => c.soEstudante)!
const [pergunta] = aulaParada.perguntas

const registro = (mudancas: Partial<Guardado> = {}): Guardado => ({
  legenda: { videoId: ID, titulo: 'Parada no pronto-socorro', duracao: 522, idioma: 'pt', temTempos: true, falas: [] },
  aula: aulaParada,
  nivel: 'curioso',
  momento: 'ao-vivo',
  parouEm: 100,
  terminou: false,
  respostas: {},
  momentos: [],
  provedor: 'claude',
  atualizadoEm: '2026-12-28T10:00:00.000Z',
  ...mudancas,
})

const pedir = vi.fn(() => new Promise<Response>(() => {}))

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('fetch', pedir)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

function abrir(mudancas: Partial<Guardado> = {}, endereco = `/revisao/${ID}`) {
  guardados.salvar(registro(mudancas))
  window.history.replaceState(null, '', endereco)
  return render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
const salvo = () => guardados.ler(ID)!
const botao = (nome: string | RegExp) => screen.getByRole('button', { name: nome })
const clicar = (nome: string | RegExp) => fireEvent.click(botao(nome))
/** Fechar volta no histórico, e o navegador só avisa depois. */
const fechou = (fazer: () => void) =>
  act(async () => {
    const volta = new Promise((ok) => window.addEventListener('popstate', ok, { once: true }))
    fazer()
    await volta
  })
const secao = (nome: RegExp) => within(screen.getByRole('region', { name: nome }))

describe('Revisão', () => {
  it('título, assunto, resumo, mapa completo, cena por cena e rodapé da área, sem chamar o servidor', () => {
    abrir()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Parada no pronto-socorro')
    expect(document.title).toBe('Parada no pronto-socorro · Hub de ensino')
    expect(screen.getByText('Assunto identificado: Saúde')).toBeTruthy()
    expect(screen.getByText(aulaParada.resumo.curioso)).toBeTruthy()
    expect(secao(/Mapa mental completo/).getByText(aulaParada.mapa.raiz)).toBeTruthy()
    expect(secao(/Cena por cena/).getByText(primeira!.titulo.curioso)).toBeTruthy()
    expect(secao(/Cena por cena/).queryByText(soEstudante.titulo.curioso)).toBeNull()
    expect(secao(/Cena por cena/).getAllByRole('figure').length).toBeGreaterThan(0)
    expect(screen.getByText('Conteúdo educativo. Não substitui orientação médica.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Voltar ao vídeo' }).getAttribute('href')).toBe(`/assistir/${ID}`)
    expect(screen.getByRole('link', { name: 'Assistir de novo' }).getAttribute('href')).toBe(`/assistir/${ID}?t=0`)
    expect(pedir).not.toHaveBeenCalled()
  })

  it('Assistir de novo, Praticar e Refazer a aula ficam na mesma fileira, e a área tem o símbolo dela', () => {
    abrir()
    const fileira = screen.getByRole('link', { name: 'Assistir de novo' }).parentElement!
    expect([...fileira.children].map((e) => e.textContent)).toEqual(['Assistir de novo', 'Praticar', 'Refazer a aula'])
    expect(document.querySelector('.assunto-identificado .simbolo-da-area')).toBeTruthy()
  })

  it('matemática mostra o mapa de matemática e o rodapé geral', () => {
    abrir({ aula: aulaParabola })
    expect(secao(/Mapa mental completo/).getByText(aulaParabola.mapa.raiz)).toBeTruthy()
    expect(screen.getByText('Conteúdo educativo, preparado com IA. Confira as fontes.')).toBeTruthy()
  })

  it('o botão de cada cena abre o vídeo no ponto; sem tempos, não há botão', () => {
    abrir()
    expect(screen.getByRole('link', { name: 'Voltar ao vídeo em 0:48' }).getAttribute('href')).toBe(`/assistir/${ID}?t=48`)
    cleanup()
    abrir({ aula: { ...aulaParada, cenas: aulaParada.cenas.map((c) => ({ ...c, inicio: null, fim: null })) } })
    expect(screen.queryByRole('link', { name: /Voltar ao vídeo em/ })).toBeNull()
    expect(secao(/Cena por cena/).getByText(primeira!.titulo.curioso)).toBeTruthy()
  })

  it('Praticar abre os exercícios no lugar da revisão; sair volta para ela', async () => {
    abrir()
    clicar('Praticar')
    expect(screen.getByText(/^Exercício 1 de \d$/)).toBeTruthy()
    expect(screen.queryByRole('region', { name: /Cena por cena/ })).toBeNull()
    await fechou(() => clicar('Voltar à revisão'))
    expect(secao(/Cena por cena/)).toBeTruthy()
    expect(document.activeElement).toBe(botao('Praticar'))
    expect(pedir).not.toHaveBeenCalled()
  })

  it('"Ver na aula" leva à cena e guarda o exercício para continuar', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    const passos = { tipo: 'passos' as const, itens: ['um', 'dois', 'três'] }
    const cenas = aulaParada.cenas.map((c, i) => ({ ...c, diagrama: i === 0 ? { curioso: passos, estudante: passos } : { curioso: null, estudante: null } }))
    abrir({ aula: { ...aulaParada, cenas, glossario: [] } })
    clicar('Praticar')
    // Sobe a última até o topo: ou acerta, ou erra; aqui interessa errar.
    const ordem = () => screen.getAllByRole('button').filter((b) => b.dataset.id).map((b) => b.dataset.id!)
    while (ordem().join() === 'três,um,dois' || ordem().join() === 'um,dois,três' || (screen.getByRole('button', { name: 'Conferir' }) as HTMLButtonElement).disabled) {
      const [a, b] = ordem()
      clicar(new RegExp(a!))
      clicar(new RegExp(b!))
    }
    clicar('Conferir')
    await fechou(() => clicar('Ver na aula'))
    const cena = screen.getByRole('article', { name: primeira!.titulo.curioso })
    expect(document.activeElement).toBe(cena)
    clicar('Continuar')
    expect(screen.getByText('Exercício 1 de 1')).toBeTruthy()
    expect(botao('Continuar')).toBeTruthy()
  })

  describe('Praticar no histórico', () => {
    const naTela = () => screen.queryByRole('button', { name: 'Voltar à revisão' }) !== null
    /** O que identifica os exercícios em andamento: o mesmo pedaço da página. */
    const treino = () => document.querySelector('.praticar')
    const andar = (passos: 1 | -1) => fechou(() => window.history.go(passos))

    it('o Voltar do navegador fecha e guarda os exercícios; o Avançar os reabre', async () => {
      abrir()
      clicar('Praticar')
      expect(naTela()).toBe(true)
      const antes = treino()
      await andar(-1)
      expect(naTela()).toBe(false)
      expect(window.location.pathname + window.location.search).toBe(`/revisao/${ID}`)
      expect(document.activeElement).toBe(botao('Continuar'))
      await andar(1)
      expect(naTela()).toBe(true)
      expect(treino()).toBe(antes)
    })

    it('"Voltar à revisão" não empilha entradas', async () => {
      abrir()
      clicar('Praticar')
      const quantas = window.history.length
      await fechou(() => clicar('Voltar à revisão'))
      expect(naTela()).toBe(false)
      expect(document.activeElement).toBe(botao('Praticar'))
      clicar('Praticar')
      await fechou(() => clicar('Voltar à revisão'))
      expect(window.history.length).toBe(quantas)
      expect(window.location.search).toBe('')
    })

    it('recarregar com os exercícios abertos os abre de novo, e dá para fechar', () => {
      abrir({}, `/revisao/${ID}?praticar=1`)
      expect(naTela()).toBe(true)
      clicar('Voltar à revisão')
      expect(naTela()).toBe(false)
      expect(window.location.pathname + window.location.search).toBe(`/revisao/${ID}`)
      expect(document.activeElement).toBe(botao('Praticar'))
    })

    it('sem material, o endereço dos exercícios mostra a revisão', () => {
      abrir({ aula: { ...aulaParada, glossario: [], cenas: aulaParada.cenas.map((c) => ({ ...c, diagrama: { curioso: null, estudante: null } })) } }, `/revisao/${ID}?praticar=1`)
      expect(naTela()).toBe(false)
      expect(secao(/Cena por cena/)).toBeTruthy()
    })
  })

  it('sem material para exercícios, não há botão Praticar', () => {
    abrir({ aula: { ...aulaParada, glossario: [], cenas: aulaParada.cenas.map((c) => ({ ...c, diagrama: { curioso: null, estudante: null } })) } })
    expect(screen.queryByRole('button', { name: 'Praticar' })).toBeNull()
  })

  it('perguntas só no Estudante, com um caminho visível para trocar de nível', () => {
    abrir()
    expect(screen.queryByText(pergunta!.texto, { exact: false })).toBeNull()
    clicar('Ver como Estudante')
    expect(screen.getByText(pergunta!.texto, { exact: false })).toBeTruthy()
    expect(botao('Estudante').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText(aulaParada.resumo.estudante)).toBeTruthy()
    expect(salvo().nivel).toBe('estudante')
  })

  it('a resposta mostra certa, errada e explicação, continua ao reabrir, e dá para refazer', () => {
    abrir({ nivel: 'estudante' })
    expect(screen.queryByText(pergunta!.explicacao)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Refazer as perguntas' })).toBeNull()
    const errada = (pergunta!.certa + 1) % pergunta!.opcoes.length
    fireEvent.click(botao(pergunta!.opcoes[errada]!))
    const conferir = () => {
      expect(botao(new RegExp(`${pergunta!.opcoes[errada]}.*Sua resposta`)).getAttribute('aria-pressed')).toBe('true')
      expect(botao(new RegExp(`${pergunta!.opcoes[pergunta!.certa]}.*Certa`))).toBeTruthy()
      expect(screen.getByText(pergunta!.explicacao)).toBeTruthy()
    }
    conferir()
    expect(salvo().respostas).toEqual({ 0: errada })
    cleanup()
    render(<App />)
    conferir()
    clicar('Refazer as perguntas')
    expect(screen.queryByText(pergunta!.explicacao)).toBeNull()
    expect(salvo().respostas).toEqual({})
  })

  describe('o certo e o errado a caneta', () => {
    const opcao = (k: number) => botao(new RegExp(`^${pergunta!.opcoes[k]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
    const marca = (k: number) => opcao(k).querySelector('svg.marca-a-caneta')?.getAttribute('data-marca') ?? null
    const certa = pergunta!.certa
    const errada = (certa + 1) % pergunta!.opcoes.length
    const desenhando = () => document.querySelectorAll('.perguntas article.agora').length

    it('errou: um traço curto na escolhida, o certo na certa, tudo dito também em palavras, sem perder o foco', () => {
      abrir({ nivel: 'estudante' })
      act(() => opcao(errada).focus())
      fireEvent.click(opcao(errada))
      expect([marca(errada), marca(certa)]).toEqual(['traco', 'certo'])
      expect(opcao(errada).textContent).toMatch(/Sua resposta, errada$/)
      expect(opcao(certa).textContent).toMatch(/Certa$/)
      expect(opcao(errada).querySelector('svg')!.getAttribute('aria-hidden')).toBe('true')
      expect(document.activeElement).toBe(opcao(errada))
      expect(screen.getByText(`Errada. A certa é: ${pergunta!.opcoes[certa]}`).closest('[aria-live]')).toBeTruthy()
    })

    it('acertou: só o certo', () => {
      abrir({ nivel: 'estudante' })
      fireEvent.click(opcao(certa))
      expect(document.querySelectorAll('.perguntas svg.marca-a-caneta')).toHaveLength(1)
      expect(marca(certa)).toBe('certo')
      expect(screen.getByText('Certa.')).toBeTruthy()
    })

    it('só se desenha a pergunta que acabou de ser respondida', () => {
      vi.useFakeTimers()
      try {
        // Guardada de outra visita: já vem pronta.
        abrir({ nivel: 'estudante', respostas: { 0: errada } })
        expect(marca(errada)).toBe('traco')
        expect(desenhando()).toBe(0)
        // A mesma resposta de novo não redesenha; outra, sim.
        fireEvent.click(opcao(errada))
        expect(desenhando()).toBe(0)
        fireEvent.click(opcao(certa))
        expect(desenhando()).toBe(1)
        expect(marca(errada)).toBeNull()
        // Terminado o traço, ir a outra parte da tela e voltar não o repete.
        act(() => void vi.advanceTimersByTime(1500))
        expect(desenhando()).toBe(0)
        fireEvent.click(opcao(errada))
        clicar('Curioso')
        clicar('Estudante')
        expect(marca(errada)).toBe('traco')
        expect(desenhando()).toBe(0)
      } finally {
        vi.useRealTimers()
      }
    })
  })

  it('mostra os artigos da aula em qualquer nível', () => {
    const fontes = [{ id: 'a1', titulo: 'Uma revisão', revista: 'R', ano: 2025, url: 'https://doi.org/10.1/1', tipo: 'revisao' as const }]
    abrir({ aula: { ...aulaParada, fontes } })
    expect(screen.getByRole('link', { name: 'Uma revisão' })).toBeTruthy()
  })

  it('momentos salvos podem ser abertos, editados e apagados', () => {
    abrir({ momentos: [{ id: 'm', t: 140, cenaId: 'fv', nota: 'antes', criadoEm: '2026-12-28T10:00:00.000Z' }] })
    expect(screen.getByText('antes')).toBeTruthy()
    clicar('Editar')
    fireEvent.change(screen.getByRole('textbox', { name: 'Anotação (opcional)' }), { target: { value: 'depois' } })
    clicar('Guardar anotação')
    expect(salvo().momentos[0]!.nota).toBe('depois')
    clicar('Apagar')
    clicar('Confirmar exclusão')
    expect(salvo().momentos).toEqual([])
    cleanup()
    abrir({ momentos: [{ id: 'm', t: 140, cenaId: 'fv', nota: '', criadoEm: '2026-12-28T10:00:00.000Z' }] })
    clicar('Ir para o momento de 2:20')
    expect(window.location.pathname + window.location.search).toBe(`/assistir/${ID}?t=140`)
  })

  it('vídeo sem aula leva ao início com aviso', async () => {
    window.history.replaceState(null, '', '/revisao/zzzzzzzzzzz')
    render(<App />)
    expect(await screen.findByText(/ainda não tem aula/)).toBeTruthy()
    expect(window.location.pathname).toBe('/')
    const campo = screen.getByRole('textbox', { name: /quer aprender/ }) as HTMLInputElement
    expect(campo.value).toBe('https://www.youtube.com/watch?v=zzzzzzzzzzz')
    expect(campo.getAttribute('aria-invalid')).toBe('false')
  })

  it('a aula pronta abre sem nada guardado, com o crédito', () => {
    window.history.replaceState(null, '', `/revisao/${videoPronto.id}`)
    render(<App />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(videoPronto.titulo)
    expect(screen.getByText(new RegExp(videoPronto.canal))).toBeTruthy()
  })

  it('os diagramas só começam a se desenhar quando entram na vista', () => {
    const vigiados: { avisar: (visivel: boolean) => void; alvo?: Element }[] = []
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        item: (typeof vigiados)[number]
        constructor(avisar: (e: { isIntersecting: boolean }[]) => void) {
          this.item = { avisar: (v) => avisar([{ isIntersecting: v, ...(v ? { intersectionRatio: 1 } : {}) }]) }
        }
        observe(alvo: Element) {
          this.item.alvo = alvo
          vigiados.push(this.item)
        }
        disconnect() {
          const i = vigiados.indexOf(this.item)
          if (i >= 0) vigiados.splice(i, 1)
        }
      },
    )
    abrir()
    const desenhos = () => [...document.querySelectorAll('.cena-desenho .quadro')]
    expect(desenhos().length).toBeGreaterThan(1)
    expect(desenhos().every((q) => q.classList.contains('parado'))).toBe(true)
    const primeiro = desenhos()[0]!
    act(() => vigiados.find((v) => v.alvo?.contains(primeiro))!.avisar(false))
    expect(primeiro.classList.contains('parado')).toBe(true)
    act(() => vigiados.find((v) => v.alvo?.contains(primeiro))!.avisar(true))
    expect(primeiro.classList.contains('parado')).toBe(false)
    expect(desenhos()[1]!.classList.contains('parado')).toBe(true)
  })

  it('o endereço antigo leva à revisão', async () => {
    abrir({}, `/assistir/${ID}?revisar=1`)
    await waitFor(() => expect(window.location.pathname).toBe(`/revisao/${ID}`))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Parada no pronto-socorro')
    act(() => {})
  })
})
