import { AulaSchema, type Aula, type ErroIA, type Etapa, type Legenda, type Provedor, type Resultado, type Uso } from '../shared/tipos'
import type { Acervo, Tema } from './acervo'
import { juntarApoio } from './apoio'
import { buscarArtigos, type Artigo } from './artigos'
import type { ChamarCurto } from './assuntos'
import { conferirAula } from './conferir'

export type { ErroIA, Etapa, Uso }
export type RespostaIA = { stopReason: string | null; texto: string; uso: Uso }
/** `correcao`: o que a conferência recusou na resposta anterior. */
export type ChamarIA = {
  (
    l: Legenda,
    aoReceber: (trecho: string) => void,
    correcao?: string,
    /** Interrompe o pedido: ninguém mais espera a aula. */
    sinal?: AbortSignal,
    /** Resumos de apoio, os únicos que a aula pode citar. */
    artigos?: Artigo[],
    /** Temas já escritos, que a aula pode apontar em vez de reescrever: só id e título. */
    temas?: { id: string; titulo: string }[],
  ): Promise<RespostaIA>
  /** O modelo pequeno do mesmo provedor. Sem ele, não há busca de artigos. */
  curto?: ChamarCurto
}
export type ResultadoDaAula = Resultado<Aula, ErroIA> & {
  uso: Uso
  /** Gasto do modelo pequeno, que tem outro preço. */
  curto?: { modelo: string; uso: Uso }
  /** Procuramos artigos e nenhum chegou. */
  semArtigos?: true
}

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

/** Com o acervo: a aula pronta volta de graça, e os temas conhecidos poupam escrita. */
export type Reuso = { acervo: Acervo; provedor: Provedor; refazer?: boolean }

export async function gerarAula(
  l: Legenda,
  aoAvancar: (e: Etapa) => void,
  chamar: ChamarIA,
  sinal?: AbortSignal,
  buscar: typeof buscarArtigos = buscarArtigos,
  reuso?: Reuso,
): Promise<ResultadoDaAula> {
  const acervo = reuso?.acervo
  const aproveitar = reuso && !reuso.refazer
  if (aproveitar) {
    // A mesma legenda, com a mesma IA, não é paga duas vezes.
    const pronta = await tentar(() => reuso.acervo.aulaPronta(l, reuso.provedor))
    if (pronta) return { ok: true, valor: pronta, uso: { entrada: 0, saida: 0 } }
  }
  const temas = aproveitar ? ((await tentar(() => reuso.acervo.buscar([l.titulo, ...l.falas.map((f) => f.texto)].join(' '), 12))) ?? []) : []

  let artigos: Artigo[] = []
  const extras: Pick<ResultadoDaAula, 'curto' | 'semArtigos'> = {}
  const { curto } = chamar
  if (curto) {
    aoAvancar('artigos')
    artigos = await juntarApoio(l, curto, sinal, (uso) => (extras.curto = { modelo: curto.modelo, uso }), buscar)
    if (sinal?.aborted) return { ok: false, erro: 'indisponivel', uso: { entrada: 0, saida: 0 }, ...extras }
    if (artigos.length === 0) extras.semArtigos = true
  }
  const { usados, ...resultado } = await pedirAula(l, aoAvancar, chamar, artigos, temas, sinal)
  if (reuso && acervo && resultado.ok) {
    await tentar(() => acervo.guardar(resultado.valor, l))
    await tentar(() => acervo.guardarAula(l, reuso.provedor, resultado.valor))
    await tentar(() =>
      acervo.registrarUso({ provedor: reuso.provedor, ...resultado.uso, temasEnviados: temas.length, temasUsados: usados }),
    )
  }
  return { ...resultado, ...extras }
}

/** O acervo ajuda, mas a aula não depende dele. */
async function tentar<T>(acao: () => Promise<T>): Promise<T | null> {
  try {
    return await acao()
  } catch (erro) {
    // Só o tipo: a mensagem pode levar texto do vídeo.
    console.warn(`Falha no acervo: ${erro instanceof Error ? erro.constructor.name : typeof erro}`)
    return null
  }
}

async function pedirAula(
  l: Legenda,
  aoAvancar: (e: Etapa) => void,
  chamar: ChamarIA,
  artigos: Artigo[],
  temas: Tema[],
  sinal?: AbortSignal,
): Promise<ResultadoDaAula & { usados: number }> {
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
        artigos,
        temas.map(({ id, titulo }) => ({ id, titulo })),
      )
    } catch (erro) {
      if (erro instanceof FalhaIA) {
        somar(erro.uso)
        return { ok: false, erro: erro.tipo, uso, usados: 0 }
      }
      // Só o tipo: a mensagem de um erro desconhecido pode levar a chave ou a legenda.
      console.warn(`Falha inesperada ao gerar a aula: ${erro instanceof Error ? erro.constructor.name : typeof erro}`)
      return { ok: false, erro: 'indisponivel', uso, usados: 0 }
    }

    somar(resposta.uso)
    if (resposta.stopReason === 'refusal') return { ok: false, erro: 'recusada', uso, usados: 0 }
    const conferida = conferir(resposta, l, artigos, temas)
    if (conferida.ok) return { ok: true, valor: conferida.valor.aula, uso, usados: conferida.valor.usados }
    if (sinal?.aborted) return { ok: false, erro: 'indisponivel', uso, usados: 0 }
    correcao = resumirErros(conferida.erro)
  }
  return { ok: false, erro: 'resposta-invalida', uso, usados: 0 }
}

/** Poucos erros e curtos: podem citar texto do vídeo e não precisam crescer o pedido. */
const resumirErros = (erros: string[]) =>
  erros
    .slice(0, 8)
    .map((e) => (e.length > 200 ? `${e.slice(0, 200)}…` : e))
    .join('\n')

/** Completa, com o material guardado, as cenas que apontam um tema que foi enviado. */
function completar(aula: Aula, temaIds: unknown[], temas: Tema[]): { aula: Aula; usados: number } {
  const porId = new Map(temas.map((t) => [t.id, t]))
  const usados = new Map<string, Tema>()
  const cenas = aula.cenas.map((cena, i) => {
    const id = temaIds[i]
    const tema = typeof id === 'string' ? porId.get(id) : undefined
    if (!tema) return cena
    usados.set(cena.id, tema)
    const { curioso, estudante } = tema.outroJeito
    return { ...cena, outroJeito: { curioso: curioso || estudante, estudante }, naVidaReal: tema.naVidaReal, diagrama: tema.diagrama }
  })
  const cartoes = [
    ...aula.cartoes.filter((c) => !usados.has(c.cenaId)),
    ...[...usados].flatMap(([cenaId, tema]) => tema.cartoes.map((c, i) => ({ id: `t-${cenaId}-${i + 1}`, cenaId, ...c }))),
  ]
  return { aula: { ...aula, cenas, cartoes }, usados: usados.size }
}

function conferir(
  { stopReason, texto }: RespostaIA,
  l: Legenda,
  artigos: Artigo[],
  temas: Tema[],
): Resultado<{ aula: Aula; usados: number }, string[]> {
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
  // O formato da aula não tem `temaId`: ele é lido da resposta, na mesma ordem das cenas.
  const temaIds = (dados as { cenas: { temaId?: unknown }[] }).cenas.map((c) => c.temaId)
  const completa = completar(lida.data, temaIds, temas)

  // As fontes são as que mandamos, nunca as que a IA escreveu.
  const enviadas = artigos.map(({ id, titulo, revista, ano, url, tipo }) => ({ id, titulo, revista, ano, url, tipo }))
  const conferida = conferirAula({ ...completa.aula, fontes: enviadas }, l)
  return conferida.ok ? { ok: true, valor: { aula: conferida.valor, usados: completa.usados } } : conferida
}
