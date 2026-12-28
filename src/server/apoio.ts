// O material de apoio da aula: os assuntos do vídeo e, para cada um, os resumos de artigos.
import type { Legenda, Uso } from '../shared/tipos'
import { buscarArtigos, PRAZO_TOTAL, revezar, semRepetidos, type Artigo } from './artigos'
import { tirarAssuntos, type ChamarCurto } from './assuntos'

const MAXIMO = 8
const MAXIMO_DO_RESUMO = 2000

/**
 * No máximo 8 artigos com resumo, com ids curtos (a1, a2, ...) para a IA citar.
 * Falha e demora nunca lançam: devolve o que tiver chegado.
 */
export async function juntarApoio(
  l: Legenda,
  curto: ChamarCurto,
  sinal: AbortSignal | undefined,
  aoGastar: (uso: Uso) => void,
  buscar: typeof buscarArtigos,
  /** A busca não foi até o fim: demorou demais, falhou ou nem chegou a ter assuntos. */
  aoFalhar: () => void = () => {},
): Promise<Artigo[]> {
  const prazo = new AbortController()
  const ate = Date.now() + PRAZO_TOTAL
  const relogio = setTimeout(() => prazo.abort(), PRAZO_TOTAL)
  const parar = sinal ? AbortSignal.any([sinal, prazo.signal]) : prazo.signal
  const achados: Artigo[][] = []
  const acabou = new Promise<void>((pronto) => {
    if (parar.aborted) pronto()
    else parar.addEventListener('abort', () => pronto(), { once: true })
  })
  const procurar = async () => {
    // Um vídeo sem assunto não é falha; não conseguir tirá-los é.
    const assuntos = await tirarAssuntos(l, curto, parar, aoGastar, aoFalhar)
    if (parar.aborted) return
    await Promise.all(
      assuntos.map(async (assunto, i) => {
        const guardar = (artigos: Artigo[]) => (achados[i] = artigos.filter((a) => a.resumo))
        const r = await buscar(assunto, MAXIMO, undefined, parar, { ate, soComResumo: true, aoChegar: guardar }).catch(() => null)
        if (r?.ok) guardar(r.valor)
        else aoFalhar()
      }),
    )
  }
  await Promise.race([procurar(), acabou])
  clearTimeout(relogio)
  if (parar.aborted) aoFalhar()
  // Um por assunto de cada vez, para o primeiro não ocupar todas as vagas.
  // `semRepetidos` preserva a ordem entre artigos com resumo.
  return semRepetidos(revezar(achados.filter(Boolean)))
    .slice(0, MAXIMO)
    .map((a, i) => ({ ...a, id: `a${i + 1}`, resumo: a.resumo.slice(0, MAXIMO_DO_RESUMO) }))
}
