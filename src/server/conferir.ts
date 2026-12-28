// A conferência por que passa toda aula, nova ou reaproveitada.
import { z } from 'zod'
import { AulaSchema, CenaSchema, type Aula, type Legenda, type Resultado } from '../shared/tipos'
import { validarAula } from '../shared/validar'

/** O formato pedido à IA: o da aula, e em cada cena o tema do acervo que ela repete (ou nulo). */
export const AulaPedidaSchema = AulaSchema.extend({ cenas: z.array(CenaSchema.extend({ temaId: z.string().nullable() })) })

/** Segundos de folga para uma cena começar fora das marcas da legenda. */
const FOLGA = 5
/** Sem a duração, o quanto uma cena pode passar da última marca: a última fala ainda está sendo dita. */
const FOLGA_DO_FIM = 60

/** Cenas que começam onde a legenda não chega; vale mesmo sem a duração do vídeo. */
function foraDaLegenda(cenas: Aula['cenas'], l: Legenda): string[] {
  const marcas = l.falas.flatMap((f) => (f.inicio === null ? [] : [f.inicio]))
  if (marcas.length === 0) return []
  const primeira = Math.min(...marcas)
  const ultima = Math.max(...marcas)
  const legenda = `fora da legenda, que vai de ${primeira} s a ${ultima} s`
  return cenas.flatMap(({ id, inicio, fim }) => {
    const nome = `cena "${id.slice(0, 40)}"`
    if (inicio !== null && (inicio < primeira - FOLGA || inicio > ultima + FOLGA)) return [`${nome}: começa em ${inicio} s, ${legenda}`]
    if (l.duracao === null && fim !== null && fim > ultima + FOLGA_DO_FIM) return [`${nome}: termina em ${fim} s, ${legenda}`]
    return []
  })
}

/** Ficam as fontes citadas; em saúde, sem fonte não há "Na vida real". */
function comFontes(aula: Aula): Aula {
  const citadas = new Set(aula.cenas.flatMap((c) => c.fonteIds))
  return {
    ...aula,
    fontes: aula.fontes.filter((f) => citadas.has(f.id)),
    cenas: aula.cenas.map((c) => (aula.materia === 'saude' && c.fonteIds.length === 0 ? { ...c, naVidaReal: null } : c)),
  }
}

export function conferirAula(aula: Aula, l: Legenda): Resultado<Aula, string[]> {
  const temMarcas = l.temTempos || l.falas.some((f) => f.inicio !== null)
  const fora = foraDaLegenda(aula.cenas, l)
  const validada = validarAula(aula, { duracao: l.duracao, temTempos: temMarcas })
  if (fora.length === 0) return validada.ok ? { ok: true, valor: comFontes(validada.valor) } : validada
  return { ok: false, erro: [...fora, ...(validada.ok ? [] : validada.erro)] }
}

/** Uma aula que veio de um arquivo: formato e conteúdo, como se fosse nova. */
export function revalidar(dados: unknown, l: Legenda): Resultado<Aula, string[]> {
  const lida = AulaSchema.safeParse(dados)
  return lida.success ? conferirAula(lida.data, l) : { ok: false, erro: ['formato'] }
}
