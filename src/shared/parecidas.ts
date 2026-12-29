// Quais respostas já pagas falam do mesmo que uma pergunta. Só compara palavras: sem IA e sem custo.
import { COMUNS, radicais } from './radicais'
import type { RespostaSalva } from './tipos'

const palavras = (texto: string) => new Set(radicais(texto).split(' ').filter((p) => p.length > 1 && !COMUNS.has(p)))
const emComum = (a: Set<string>, b: Set<string>) => [...a].filter((p) => b.has(p)).length

/** A mais recente antes, sem repetir a mesma pergunta com o mesmo título. */
function unicas(salvas: RespostaSalva[]): RespostaSalva[] {
  const vistas = new Set<string>()
  return salvas.filter((s) => {
    const marca = `${radicais(s.pergunta)}|${radicais(s.resposta.titulo)}`
    return !vistas.has(marca) && !!vistas.add(marca)
  })
}

/** Para a busca do hub: basta uma palavra do assunto, na pergunta ou no título. */
export function sobre(salvas: RespostaSalva[], busca: string, limite = 12): RespostaSalva[] {
  const q = palavras(busca)
  return unicas(salvas)
    .map((s) => ({ s, pontos: emComum(q, palavras(`${s.pergunta} ${s.resposta.titulo}`)) }))
    .filter((x) => x.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos)
    .slice(0, limite)
    .map((x) => x.s)
}

/** Antes de uma pergunta nova: só as que perguntam quase o mesmo, as deste vídeo primeiro. */
export function parecidas(salvas: RespostaSalva[], pergunta: string, videoId: string | null, limite = 3): RespostaSalva[] {
  const q = palavras(pergunta)
  return unicas(salvas)
    .filter((s) => {
      const outra = palavras(s.pergunta)
      const menor = Math.min(q.size, outra.size)
      return menor > 0 && emComum(q, outra) / menor >= 0.6
    })
    .sort((a, b) => Number(b.resposta.videoId === videoId) - Number(a.resposta.videoId === videoId))
    .slice(0, limite)
}
