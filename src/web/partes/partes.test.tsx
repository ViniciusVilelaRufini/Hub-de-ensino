// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { aulaParada } from '../../shared/exemplos'
import type { Cena, Diagrama } from '../../shared/tipos'
import { DiagramaView } from './diagramas/DiagramaView'
import { Explicacao } from './Explicacao'
import { Mapa } from './Mapa'

afterEach(cleanup)

const [sinais, fv] = aulaParada.cenas as [Cena, Cena]
const parado = { tocando: false, pular: true }
const animando = { tocando: true, pular: false }

const DIAGRAMAS: Diagrama[] = [
  { tipo: 'passos', itens: ['passo um', 'passo dois'] },
  {
    tipo: 'comparacao',
    esquerda: { titulo: 'lado A', pontos: ['ponto a', 'outro a'] },
    direita: { titulo: 'lado B', pontos: ['ponto b'] },
  },
  {
    tipo: 'ecg',
    tracados: [
      { ritmo: 'normal', legenda: 'ritmo bom' },
      { ritmo: 'assistolia', legenda: 'linha reta' },
    ],
  },
  { tipo: 'funcao', forma: 'quadratica', a: 1, b: -4, c: 3, xMin: -1, xMax: 5, marcarRaizes: true },
  { tipo: 'conta', linhas: ['16 − 12'], resultado: 'quatro' },
  { tipo: 'partes', todo: 'o todo', partes: [{ nome: 'uma parte', descricao: 'o que faz' }] },
  { tipo: 'linha-do-tempo', eventos: [{ quando: '1769', oque: 'uma patente' }] },
  {
    tipo: 'ciclo',
    etapas: [
      { nome: 'evapora', descricao: 'sobe' },
      { nome: 'condensa', descricao: 'vira nuvem' },
      { nome: 'chove', descricao: 'desce' },
    ],
  },
  { tipo: 'causas', causas: ['uma causa'], fato: 'o fato', consequencias: ['um efeito'] },
  { tipo: 'classificacao', raiz: 'palavras', grupos: [{ nome: 'verbos', exemplos: ['correr'] }] },
  { tipo: 'trecho', texto: 'Ser ou não ser', notas: [{ parte: 'não ser', comentario: 'a negação' }] },
]

/** Todos os textos que o diagrama traz, menos os nomes internos. */
function textosDe(valor: unknown, chave = ''): string[] {
  if (typeof valor === 'string') return ['tipo', 'ritmo', 'forma', 'parte', 'texto'].includes(chave) ? [] : [valor]
  if (valor === null || typeof valor !== 'object') return []
  return Object.entries(valor).flatMap(([k, v]) => textosDe(v, Array.isArray(valor) ? chave : k))
}

describe('DiagramaView', () => {
  it.each(DIAGRAMAS)('$tipo tem descrição acessível, "Ver de novo" e todo o texto desde o início', (diagrama) => {
    vi.useFakeTimers()
    const { container } = render(<DiagramaView diagrama={diagrama} movimento={animando} />)
    const figura = screen.getByRole('figure')
    expect(figura.getAttribute('aria-label')).toBeTruthy()
    const descricao = document.getElementById(figura.getAttribute('aria-describedby')!)
    expect(descricao?.textContent?.length).toBeGreaterThan(10)
    expect(within(figura).getByRole('button', { name: 'Ver de novo' })).toBeTruthy()
    for (const texto of textosDe(diagrama)) expect(container.textContent).toContain(texto)
    if (diagrama.tipo === 'trecho') expect(container.querySelector('blockquote')!.textContent).toContain('não ser')
    expect(container.querySelector('[aria-hidden="true"] li, [hidden]')).toBeNull()
    vi.useRealTimers()
  })

  it('funcao mostra a fórmula e as raízes', () => {
    render(<DiagramaView diagrama={DIAGRAMAS[3]!} movimento={parado} />)
    expect(screen.getByText('y = x² − 4x + 3')).toBeTruthy()
    expect(screen.getByText('Raízes: x = 1 e x = 3')).toBeTruthy()
  })

  it('ecg em movimento só enquanto o vídeo toca', () => {
    const { container, rerender } = render(<DiagramaView diagrama={DIAGRAMAS[2]!} movimento={animando} />)
    expect(container.querySelector('.ecg-parado')).toBeNull()
    rerender(<DiagramaView diagrama={DIAGRAMAS[2]!} movimento={parado} />)
    expect(container.querySelector('.ecg-parado')).toBeTruthy()
  })

  it('sem diagrama não sobra painel vazio', () => {
    const { container } = render(<DiagramaView diagrama={null} movimento={animando} />)
    expect(container.innerHTML).toBe('')
  })

  it('mostra marcação como texto', () => {
    const { container } = render(
      <DiagramaView diagrama={{ tipo: 'passos', itens: ['<img src=x onerror=alert(1)>'] }} movimento={parado} />,
    )
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>')
  })
})

function ComEstado({ cena, nivel = 'estudante' }: { cena: Cena; nivel?: 'curioso' | 'estudante' }) {
  const [outro, setOutro] = useState(false)
  return (
    <Explicacao
      cena={cena}
      nivel={nivel}
      glossario={aulaParada.glossario}
      outroJeito={outro}
      aoTrocarJeito={() => setOutro(!outro)}
      tamanho="medio"
    />
  )
}

describe('Explicacao', () => {
  it('mostra o título e o texto do nível', () => {
    const { container } = render(<ComEstado cena={fv} nivel="curioso" />)
    expect(screen.getByRole('heading', { name: fv.titulo.curioso })).toBeTruthy()
    expect(container.textContent).toContain(fv.explicacao.curioso)
  })

  it('mostra "Na vida real", com ícone e texto, só quando existe', () => {
    render(<ComEstado cena={fv} />)
    const aviso = screen.getByText('Na vida real').closest('div')!
    expect(aviso.querySelector('svg')).toBeTruthy()
    expect(aviso.textContent).toContain(fv.naVidaReal)
    cleanup()
    render(<ComEstado cena={sinais} />)
    expect(screen.queryByText('Na vida real')).toBeNull()
  })

  it('abre o significado com clique e com Enter, e fecha com Esc', async () => {
    const usuario = userEvent.setup()
    render(<ComEstado cena={fv} />)
    const termo = screen.getByRole('button', { name: /fibrilação ventricular/i })
    const significado = /ventrículos tremem/

    await usuario.click(termo)
    expect(screen.getByText(significado)).toBeTruthy()
    expect(termo.getAttribute('aria-expanded')).toBe('true')

    await usuario.keyboard('{Escape}')
    expect(screen.queryByText(significado)).toBeNull()
    expect(document.activeElement).toBe(termo)

    await usuario.keyboard('{Enter}')
    expect(screen.getByText(significado)).toBeTruthy()
  })

  it('"Não entendi" troca o texto e vira "Ver explicação original"', async () => {
    const usuario = userEvent.setup()
    const { container } = render(<ComEstado cena={sinais} />)

    await usuario.click(screen.getByRole('button', { name: 'Não entendi' }))
    expect(container.textContent).toContain(sinais.outroJeito.estudante)
    expect(container.textContent).not.toContain('Paciente irresponsivo')
    const voltar = screen.getByRole('button', { name: 'Ver explicação original' })
    expect(document.activeElement).toBe(voltar)

    await usuario.click(voltar)
    expect(container.textContent).not.toContain(sinais.outroJeito.estudante)
    expect(screen.getByRole('button', { name: 'Não entendi' })).toBeTruthy()
  })

  it('mostra marcação como texto', () => {
    const cena: Cena = { ...sinais, explicacao: { curioso: '<img src=x onerror=alert(1)>', estudante: '' } }
    const { container } = render(<ComEstado cena={cena} nivel="curioso" />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>')
  })
})

describe('Mapa', () => {
  const mapa = (ate: number | null, nivel: 'curioso' | 'estudante' = 'estudante', atual: string | null = null, aula = aulaParada) => (
    <Mapa aula={aula} nivel={nivel} cenaAtualId={atual} ate={ate} movimento={parado} />
  )

  it('um item surge quando sua cena começa e some quando o vídeo volta', () => {
    const { rerender } = render(mapa(10))
    expect(screen.getByText('Parada cardíaca')).toBeTruthy()
    expect(screen.queryByText('Não responde')).toBeNull()
    expect(screen.queryByText('Sinais')).toBeNull()

    rerender(mapa(48))
    expect(screen.getByText('Não responde')).toBeTruthy()
    expect(screen.queryByText('Choque')).toBeNull()

    rerender(mapa(140))
    expect(screen.getByText('Choque')).toBeTruthy()

    rerender(mapa(60))
    expect(screen.queryByText('Choque')).toBeNull()
  })

  it('completo quando ate é nulo', () => {
    render(mapa(null))
    expect(screen.getByText('Pulso de volta')).toBeTruthy()
  })

  it('não mostra no Curioso item de Estudante nem item de cena só de Estudante', () => {
    const aula = structuredClone(aulaParada)
    // Item sem a marca, mas de cena só de Estudante.
    aula.mapa.ramos[2]!.itens[1] = { nome: { curioso: 'Bombear', estudante: 'Bombear' }, cenaId: 'massagem', soEstudante: false }
    const { rerender } = render(mapa(null, 'curioso', null, aula))
    expect(screen.queryByText('Adrenalina')).toBeNull()
    expect(screen.queryByText('Bombear')).toBeNull()
    expect(screen.getByText('Linha reta')).toBeTruthy()
    rerender(mapa(null, 'estudante', null, aula))
    expect(screen.getByText('Adrenalina')).toBeTruthy()
    expect(screen.getByText('Bombear')).toBeTruthy()
  })

  it('um item só é o atual; os outros da mesma cena ficam marcados de leve', () => {
    render(mapa(200, 'estudante', 'fv'))
    expect(screen.getByText('Fibrilação ventricular').getAttribute('aria-current')).toBe('true')
    expect(screen.getByText('Choque').getAttribute('aria-current')).toBeNull()
    expect(screen.getByText('Choque').className).toContain('da-cena')
    expect(screen.getByText('Não responde').getAttribute('aria-current')).toBeNull()
  })
})

describe('ajustes da revisão', () => {
  const fv = aulaParada.cenas[1]!
  const explicacao = (movimento: { tocando: boolean; pular: boolean }) =>
    render(
      <Explicacao cena={fv} nivel="curioso" glossario={aulaParada.glossario} outroJeito={false} aoTrocarJeito={() => {}} tamanho="medio" movimento={movimento} />,
    )

  it.each([
    [{ tocando: true, pular: false }, true],
    [{ tocando: false, pular: false }, false],
    [{ tocando: true, pular: true }, false],
  ])('a explicação só entra animada tocando e sem pulo (%o)', (movimento, anima) => {
    expect(explicacao(movimento).container.querySelector('.trocar.entrando') !== null).toBe(anima)
  })

  const seno = (mudancas: object) =>
    ({ tipo: 'funcao', forma: 'seno', a: 1, b: 1, c: 0, xMin: -1, xMax: 7, marcarRaizes: true, ...mudancas }) as const

  it('no seno diz "neste trecho" e avisa quando corta a lista', () => {
    const tela = render(<DiagramaView diagrama={seno({})} movimento={{ tocando: true, pular: true }} />)
    expect(tela.container.textContent).toContain('Raízes neste trecho: x = 0')
    tela.rerender(<DiagramaView diagrama={seno({ b: 20, xMin: 0, xMax: 20 })} movimento={{ tocando: true, pular: true }} />)
    expect(tela.container.textContent).toContain('entre outras')
  })

  it('a função nula diz que todo x é raiz, sem lista', () => {
    const tela = render(<DiagramaView diagrama={seno({ a: 0 })} movimento={{ tocando: true, pular: true }} />)
    expect(tela.container.textContent).toContain('vale zero em todo x')
    expect(tela.container.querySelector('.raizes circle')).toBeNull()
  })

  it('com movimento reduzido não há "Ver de novo"', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    render(<DiagramaView diagrama={seno({})} movimento={{ tocando: true, pular: false }} />)
    expect(screen.queryByRole('button', { name: 'Ver de novo' })).toBeNull()
    vi.unstubAllGlobals()
  })
})
