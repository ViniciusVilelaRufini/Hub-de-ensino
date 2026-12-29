// O que os painéis mostram: cena do momento ou fixada, "Não entendi" e saltos no vídeo.
import { useState } from 'react'
import type { Aula, Nivel } from '../../shared/tipos'
import { cenasDoNivel, cenaVisivel, situacaoEm } from '../sincronia'
import { NOS_PAINEIS } from './construcao'
import { emMinutos } from './tempo'

export function usePaineis(aula: Aula, t: number, nivel: Nivel, tocando: boolean) {
  const [fixada, setFixada] = useState<string | null>(null)
  const [outroDe, setOutroDe] = useState<string | null>(null)
  const pontoEm = (para: number, n: Nivel, presaEm: string | null) => ({
    base: situacaoEm(aula, para, n).cena?.id ?? null,
    visivel: cenaVisivel(aula, para, n, presaEm)?.id ?? null,
  })
  /**
   * Onde o último salto parou: enquanto for a mesma cena, nada é reconstruído.
   * Abrir no meio do vídeo é um salto.
   */
  const [salto, setSalto] = useState(() => (t > 0 ? pontoEm(t, nivel, null) : null))
  const [saltos, setSaltos] = useState(0)

  const situacao = situacaoEm(aula, t, nivel)
  const cena = cenaVisivel(aula, t, nivel, fixada)
  const cenas = cenasDoNivel(aula, nivel)
  const presa = cena !== null && cena.id === fixada
  const pular = salto !== null && salto.base === (situacao.cena?.id ?? null) && salto.visivel === (cena?.id ?? null)

  /** Salto de tempo ou troca de nível: os painéis mostram direto o estado final. */
  const saltar = (para: number, n: Nivel = nivel, presaEm: string | null = fixada) => {
    setSaltos(saltos + 1)
    setSalto(pontoEm(para, n, presaEm))
  }

  const aviso = presa
    ? `Fixado em ${emMinutos(cena.inicio ?? 0)}. O vídeo continua.`
    : !cena
      ? `O primeiro assunto aparece em ${emMinutos(cenas[0]?.inicio ?? 0)}.`
      : situacao.quieto
        ? 'Nada novo neste trecho. Este foi o último assunto.'
        : null

  return {
    situacao,
    cena,
    cenas,
    presa,
    aviso,
    // O desenho espera o texto chegar; o mapa, o desenho.
    movimento: { tocando, pular, salto: saltos, ...NOS_PAINEIS },
    outroJeito: cena !== null && outroDe === cena.id,
    saltar,
    fixar: () => setFixada(cena?.id ?? null),
    soltar: () => {
      setFixada(null)
      setOutroDe(null)
      saltar(t, nivel, null)
    },
    /** O que a outra janela pediu, ou o que a do vídeo mostra. */
    fixarEm: (id: string | null) => {
      if (id === fixada) return
      setFixada(id)
      if (id !== null) return
      setOutroDe(null)
      saltar(t, nivel, null)
    },
    fixadaId: fixada,
    /** Trocar o texto fixa a cena, para ele não sumir durante a leitura. */
    trocarJeito: () => {
      if (!cena) return
      setOutroDe(outroDe === cena.id ? null : cena.id)
      setFixada(cena.id)
    },
    limpar: () => {
      setFixada(null)
      setOutroDe(null)
      setSalto(null)
    },
  }
}
