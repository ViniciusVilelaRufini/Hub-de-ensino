// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { videoPronto } from '../../shared/aulaPronta'
import { aulaParabola, aulaParada } from '../../shared/exemplos'
import { App } from '../App'
import { guardados, type Guardado } from '../guardados'
import { memoria } from '../memoria'
import { registroPronto } from '../registroPronto'
import { filtrar } from './Biblioteca'

const video = (id: string, titulo: string, aula = aulaParada, dia = '01'): Guardado => {
  const base = registroPronto()
  return { ...base, aula, legenda: { ...base.legenda, videoId: id, titulo }, atualizadoEm: `2026-12-${dia}T10:00:00.000Z` }
}
const saude = video('aaaaaaaaaaa', 'Parada cardíaca', aulaParada, '02')
const matematica = video('bbbbbbbbbbb', 'Parábolas na prática', aulaParabola, '03')

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function abrir(endereco = '/biblioteca') {
  window.history.replaceState(null, '', endereco)
  return render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
const titulos = () => screen.queryAllByRole('heading', { level: 3 }).map((h) => h.textContent)
const buscar = (texto: string) => fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar pelo título' }), { target: { value: texto } })
const areas = () => within(screen.getByRole('group', { name: 'Área' })).getAllByRole('button').map((b) => b.textContent)
const clicar = (nome: string) => fireEvent.click(screen.getByRole('button', { name: nome }))

describe('filtrar', () => {
  const lista = [matematica, saude]
  it('a busca ignora acentos e maiúsculas, e vale junto com o filtro', () => {
    expect(filtrar(lista, 'PARABOLAS', 'todas')).toEqual([matematica])
    expect(filtrar(lista, ' cardiaca ', 'todas')).toEqual([saude])
    expect(filtrar(lista, 'par', 'todas')).toEqual(lista)
    expect(filtrar(lista, 'par', 'saude')).toEqual([saude])
    expect(filtrar(lista, 'parábolas', 'saude')).toEqual([])
  })
})

describe('Biblioteca', () => {
  beforeEach(() => {
    guardados.salvar(saude)
    guardados.salvar(matematica)
  })

  it('todos os vídeos, do mais recente ao mais antigo, com as áreas que a pessoa estudou', () => {
    abrir()
    expect(document.title).toBe('Biblioteca · Hub de ensino')
    expect(titulos()).toEqual(['Parábolas na prática', 'Parada cardíaca'])
    expect(areas()).toEqual(['Todas', 'Matemática', 'Saúde'])
    const menu = within(screen.getByRole('navigation', { name: 'Principal' }))
    expect(menu.getByRole('link', { name: 'Biblioteca' }).getAttribute('aria-current')).toBe('page')
  })

  it('sem resultados, diz e limpa a busca e o filtro', () => {
    abrir()
    clicar('Saúde')
    buscar('parabola')
    expect(screen.getByText('Nenhum vídeo encontrado.')).toBeTruthy()
    clicar('Limpar busca')
    expect(titulos()).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Todas' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('apagar pede confirmação e leva os cartões; a área que ficou sem vídeo sai do filtro', () => {
    memoria.incluir(saude.legenda.videoId, aulaParada, 'curioso', '2026-12-28')
    abrir()
    clicar('Saúde')
    clicar('Remover Parada cardíaca')
    expect(guardados.ler(saude.legenda.videoId)).not.toBeNull()
    expect(screen.getByText(/Apaga também os cartões, os momentos e as anotações/)).toBeTruthy()
    clicar('Confirmar remoção de Parada cardíaca')
    expect(guardados.ler(saude.legenda.videoId)).toBeNull()
    expect(memoria.listar()).toEqual([])
    expect(titulos()).toEqual(['Parábolas na prática'])
  })

  it('cada vídeo pode ser refeito, menos a aula pronta', () => {
    guardados.salvar(video(videoPronto.id, videoPronto.titulo))
    abrir()
    expect(screen.getAllByRole('link', { name: /Refazer a aula/ }).map((a) => a.getAttribute('href'))).toEqual([
      '/preparar/bbbbbbbbbbb?refazer=1',
      '/preparar/aaaaaaaaaaa?refazer=1',
    ])
  })

  it('sem vídeos, diz como começar; aula ilegível é avisada', () => {
    localStorage.clear()
    abrir()
    expect(screen.getByText(/Nenhum vídeo por aqui ainda/)).toBeTruthy()
    expect(screen.getByText(/ficam no navegador e no endereço em que foram preparadas/)).toBeTruthy()
    cleanup()
    localStorage.setItem('hub:v1:ccccccccccc', '{lixo')
    abrir()
    expect(screen.getByText(/não pôde ser lida/)).toBeTruthy()
  })

  it('o início mostra uma fileira dos mais recentes e leva a todos, dizendo quantos são', () => {
    for (const n of [3, 4, 5, 6, 7, 8]) guardados.salvar(video(String(n).repeat(11), `Vídeo ${n}`, aulaParada, `0${n + 1}`))
    abrir('/')
    const fileira = within(screen.getByRole('region', { name: 'Continuar' }))
    expect(fileira.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([8, 7, 6, 5].map((n) => `Vídeo ${n}`))
    expect(screen.getByRole('link', { name: 'Ver todos (8)' }).getAttribute('href')).toBe('/biblioteca')
  })
})
