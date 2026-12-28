import { AulaSchema, type Aula, type ErroIA, type Etapa, type Legenda, type Resultado, type Uso } from '../shared/tipos'
import { validarAula } from '../shared/validar'

export type { ErroIA, Etapa, Uso }
export type RespostaIA = { stopReason: string | null; texto: string; uso: Uso }
/** `correcao`: o que a conferência recusou na resposta anterior. */
export type ChamarIA = (
  l: Legenda,
  aoReceber: (trecho: string) => void,
  correcao?: string,
  /** Interrompe o pedido: ninguém mais espera a aula. */
  sinal?: AbortSignal,
) => Promise<RespostaIA>
export type ResultadoDaAula = Resultado<Aula, ErroIA> & { uso: Uso }

/** Cada provedor traduz os próprios erros. A mensagem nunca leva chave, token nem legenda. */
export class FalhaIA extends Error {
  readonly tipo: ErroIA
  readonly uso: Uso | undefined

  constructor(tipo: ErroIA, uso?: Uso) {
    super(`falha da IA: ${tipo}`)
    this.name = 'FalhaIA'
    this.tipo = tipo
    this.uso = uso
  }
}

export async function gerarAula(
  l: Legenda,
  aoAvancar: (e: Etapa) => void,
  chamar: ChamarIA,
  sinal?: AbortSignal,
): Promise<ResultadoDaAula> {
  const uso: Uso = { entrada: 0, saida: 0 }
  const somar = (parcela?: Uso) => {
    uso.entrada += parcela?.entrada ?? 0
    uso.saida += parcela?.saida ?? 0
  }
  let nosDiagramas = false
  let correcao: string | undefined

  aoAvancar('assuntos')
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    let recebido = ''
    let resposta: RespostaIA
    try {
      resposta = await chamar(
        l,
        (trecho) => {
          if (nosDiagramas) return
          recebido += trecho
          if (recebido.includes('"cenas"')) {
            nosDiagramas = true
            aoAvancar('diagramas')
          }
        },
        correcao,
        sinal,
      )
    } catch (erro) {
      if (erro instanceof FalhaIA) {
        somar(erro.uso)
        return { ok: false, erro: erro.tipo, uso }
      }
      // Só o tipo: a mensagem de um erro desconhecido pode levar a chave ou a legenda.
      console.warn(`Falha inesperada ao gerar a aula: ${erro instanceof Error ? erro.constructor.name : typeof erro}`)
      return { ok: false, erro: 'indisponivel', uso }
    }

    somar(resposta.uso)
    if (resposta.stopReason === 'refusal') return { ok: false, erro: 'recusada', uso }
    const conferida = conferir(resposta, l)
    if (conferida.ok) return { ...conferida, uso }
    if (sinal?.aborted) return { ok: false, erro: 'indisponivel', uso }
    correcao = resumirErros(conferida.erro)
  }
  return { ok: false, erro: 'resposta-invalida', uso }
}

/** Poucos erros e curtos: podem citar texto do vídeo e não precisam crescer o pedido. */
const resumirErros = (erros: string[]) =>
  erros
    .slice(0, 8)
    .map((e) => (e.length > 200 ? `${e.slice(0, 200)}…` : e))
    .join('\n')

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

function conferir({ stopReason, texto }: RespostaIA, l: Legenda): Resultado<Aula, string[]> {
  const recusar = (...erro: string[]) => ({ ok: false as const, erro })
  if (stopReason === 'max_tokens' || stopReason === 'model_context_window_exceeded')
    return recusar('a resposta ficou incompleta por falta de espaço: escreva de forma mais curta')
  if (stopReason === 'schema_enforcement_failed') return recusar('a resposta não seguiu o formato pedido')

  let dados: unknown
  try {
    dados = JSON.parse(texto)
  } catch {
    return recusar('a resposta não é um JSON válido')
  }
  const lida = AulaSchema.safeParse(dados)
  if (!lida.success)
    return recusar(...lida.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`))

  // A IA ainda não recebe artigos: qualquer fonte que ela cite é inventada.
  const temMarcas = l.temTempos || l.falas.some((f) => f.inicio !== null)
  const fora = foraDaLegenda(lida.data.cenas, l)
  const validada = validarAula({ ...lida.data, fontes: [] }, { duracao: l.duracao, temTempos: temMarcas })
  if (fora.length === 0) return validada
  return recusar(...fora, ...(validada.ok ? [] : validada.erro))
}
