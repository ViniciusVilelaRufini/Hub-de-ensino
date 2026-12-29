import { AulaSchema, type Aula, type ErroIA, type Etapa, type Legenda, type Provedor, type Resultado, type Uso } from '../shared/tipos'
import type { Acervo, RegistroDeUso, Tema } from './acervo'
import { juntarApoio } from './apoio'
import { buscarArtigos, type Artigo } from './artigos'
import type { ChamarCurto } from './assuntos'
import { conferirAula } from './conferir'

export type { ErroIA, Etapa, Uso }
export type RespostaIA = { stopReason: string | null; texto: string; uso: Uso }
/** O que a IA vê de um tema: o bastante para julgar, e o que ele poupa de escrever. */
export type TemaOferecido = Pick<Tema, 'id' | 'titulo' | 'materia' | 'resumo'> & { tem: string[] }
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
    /** Temas já escritos, que a aula pode apontar em vez de reescrever. */
    temas?: TemaOferecido[],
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
  /** Veio pronta do acervo: não custou nada. */
  guardada?: true
  /** A chamada foi cortada no meio: `uso` é só um piso. */
  peloMenos?: true
}

/** Cada provedor traduz os próprios erros. A mensagem nunca leva chave, token nem legenda. */
export class FalhaIA extends Error {
  readonly tipo: ErroIA
  readonly uso: Uso | undefined

  /** Pesquisas já feitas quando falhou: também são cobradas. */
  readonly buscas: number | undefined

  /** Cortada no meio: o uso é só o que tinha chegado, um piso do que será cobrado. */
  readonly cortada: boolean

  constructor(tipo: ErroIA, uso?: Uso, buscas?: number, cortada = false) {
    super(`falha da IA: ${tipo}`)
    this.name = 'FalhaIA'
    this.tipo = tipo
    this.uso = uso
    this.buscas = buscas
    this.cortada = cortada
  }
}

/** Com o acervo: a aula pronta volta de graça, e os temas conhecidos poupam escrita. */
export type Reuso = {
  acervo: Acervo
  provedor: Provedor
  refazer?: boolean
  /** Ninguém mais espera: guarda a aula mesmo sem os artigos, para o que foi pago não se perder. */
  abandonada?: () => boolean
}

export async function gerarAula(
  l: Legenda,
  aoAvancar: (e: Etapa) => void,
  chamar: ChamarIA,
  sinal?: AbortSignal,
  buscar: typeof buscarArtigos = buscarArtigos,
  reuso?: Reuso,
): Promise<ResultadoDaAula> {
  const aproveitar = reuso && !reuso.refazer
  if (aproveitar) {
    // A mesma legenda, com a mesma IA, não é paga duas vezes.
    const pronta = await tentar(() => reuso.acervo.aulaPronta(l, reuso.provedor))
    if (pronta) return { ok: true, valor: pronta, uso: { entrada: 0, saida: 0 }, guardada: true }
  }
  const temas = aproveitar ? ((await tentar(() => reuso.acervo.buscar([l.titulo, ...l.falas.map((f) => f.texto)].join(' '), 12))) ?? []) : []

  let artigos: Artigo[] = []
  let buscaFalhou = false
  const extras: Pick<ResultadoDaAula, 'curto' | 'semArtigos'> = {}

  /** Toda geração que gastou é registrada, tenha dado certo ou não. */
  const registrar = async (resultado: ResultadoDaAula, usados: number) => {
    if (!reuso) return
    const registro: RegistroDeUso = {
      provedor: reuso.provedor,
      ok: resultado.ok,
      ...(resultado.ok ? {} : { erro: resultado.erro }),
      ...(resultado.peloMenos && { peloMenos: true }),
      ...resultado.uso,
      ...(extras.curto ? { curto: { modelo: extras.curto.modelo, ...extras.curto.uso } } : {}),
      temasEnviados: temas.length,
      temasUsados: usados,
    }
    await tentar(() => reuso.acervo.registrarUso(registro))
  }

  const { curto } = chamar
  if (curto) {
    aoAvancar('artigos')
    artigos = await juntarApoio(
      l,
      curto,
      sinal,
      (uso) => (extras.curto = { modelo: curto.modelo, uso }),
      buscar,
      () => (buscaFalhou = true),
    )
    if (sinal?.aborted) {
      const desistiu: ResultadoDaAula = { ok: false, erro: 'indisponivel', uso: { entrada: 0, saida: 0 }, ...extras }
      await registrar(desistiu, 0)
      return desistiu
    }
    if (artigos.length === 0) extras.semArtigos = true
  }
  const { usados, ...resultado } = await pedirAula(l, aoAvancar, chamar, artigos, temas, sinal)
  if (reuso && resultado.ok) {
    const { acervo, provedor, refazer } = reuso
    // Refeita, o que o acervo tinha deste vídeo sai antes.
    if (refazer) await tentar(() => acervo.esquecerVideo(l.videoId))
    await tentar(() => acervo.guardar(resultado.valor, l, { substituir: !!refazer }))
    // Sem os artigos por uma falha passageira, a aula não vira a definitiva.
    if (!(buscaFalhou && artigos.length === 0) || reuso.abandonada?.()) await tentar(() => acervo.guardarAula(l, provedor, resultado.valor))
  }
  await registrar(resultado, usados)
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
    // Uma nova tentativa escreve tudo, sem temas.
    const oferecidos = tentativa === 0 ? temas : []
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
        oferecidos.map(oferecer),
      )
    } catch (erro) {
      if (erro instanceof FalhaIA) {
        somar(erro.uso)
        return { ok: false, erro: erro.tipo, uso, usados: 0, ...(erro.cortada && { peloMenos: true }) }
      }
      // Só o tipo: a mensagem de um erro desconhecido pode levar a chave ou a legenda.
      console.warn(`Falha inesperada ao gerar a aula: ${erro instanceof Error ? erro.constructor.name : typeof erro}`)
      return { ok: false, erro: 'indisponivel', uso, usados: 0 }
    }

    somar(resposta.uso)
    if (resposta.stopReason === 'refusal') return { ok: false, erro: 'recusada', uso, usados: 0 }
    const conferida = conferir(resposta, l, artigos, oferecidos)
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

/** Gráfico, conta e trecho comentado são de um exemplo só: cada aula escreve os seus. */
const DE_UM_CASO_SO = new Set(['funcao', 'conta', 'trecho'])
const reaproveitavel = (d: Aula['cenas'][number]['diagrama']['curioso']) => (d && !DE_UM_CASO_SO.has(d.tipo) ? d : null)
/** O que a IA escreveu de um caso só fica; no resto, vale o do tema. */
const escolhido = (daAula: Aula['cenas'][number]['diagrama']['curioso'], doTema: Aula['cenas'][number]['diagrama']['curioso']) =>
  daAula && DE_UM_CASO_SO.has(daAula.tipo) ? daAula : (reaproveitavel(doTema) ?? daAula)

/** Número de um caso ("são 3 passos", "100 por minuto") pode não valer no outro. */
const semNumeros = (...textos: string[]) => textos.every((t) => !/\d/.test(t))
const outroJeitoServe = ({ outroJeito }: Tema) => semNumeros(outroJeito.curioso, outroJeito.estudante)
const cartoesQueServem = ({ cartoes }: Tema) => (semNumeros(...cartoes.flatMap((c) => [c.frente, c.verso])) ? cartoes : [])

function oferecer(tema: Tema): TemaOferecido {
  const { id, titulo, materia, resumo, diagrama, naVidaReal } = tema
  const tem = [
    outroJeitoServe(tema) ? 'outroJeito' : null,
    materia !== 'saude' && naVidaReal ? 'naVidaReal' : null,
    reaproveitavel(diagrama.curioso) ? 'diagrama curioso' : null,
    reaproveitavel(diagrama.estudante) ? 'diagrama estudante' : null,
    cartoesQueServem(tema).length ? 'cartoes' : null,
  ].filter((p) => p !== null)
  return { id, titulo, materia, resumo, tem }
}

/** Completa, com o material guardado, as cenas que apontam um tema que foi enviado. */
function completar(aula: Aula, temaIds: unknown[], temas: Tema[]): { aula: Aula; usados: number; deOutraArea: string[] } {
  const porId = new Map(temas.map((t) => [t.id, t]))
  const usados = new Map<string, Tema>()
  const deOutraArea: string[] = []
  const cenas = aula.cenas.map((cena, i) => {
    const id = temaIds[i]
    const tema = typeof id === 'string' ? porId.get(id) : undefined
    if (!tema) return cena
    if (tema.materia !== aula.materia) {
      deOutraArea.push(`cena "${cena.id.slice(0, 40)}": o tema indicado é de outra área; deixe "temaId" null e escreva a cena inteira`)
      return cena
    }
    usados.set(cena.id, tema)
    const { curioso, estudante } = outroJeitoServe(tema) ? tema.outroJeito : { curioso: '', estudante: '' }
    return {
      ...cena,
      outroJeito: estudante || curioso ? { curioso: curioso || estudante, estudante: estudante || curioso } : cena.outroJeito,
      // Em saúde, o "Na vida real" é sempre o desta aula, sustentado pelas fontes dela.
      naVidaReal: aula.materia === 'saude' ? cena.naVidaReal : (tema.naVidaReal ?? cena.naVidaReal),
      diagrama: {
        curioso: escolhido(cena.diagrama.curioso, tema.diagrama.curioso),
        estudante: escolhido(cena.diagrama.estudante, tema.diagrama.estudante),
      },
    }
  })
  const comCartoes = [...usados].filter(([, tema]) => cartoesQueServem(tema).length > 0)
  const substituidas = new Set(comCartoes.map(([cenaId]) => cenaId))
  const cartoes = [
    ...aula.cartoes.filter((c) => !substituidas.has(c.cenaId)),
    ...comCartoes.flatMap(([cenaId, tema]) => tema.cartoes.map((c, i) => ({ id: `t-${cenaId}-${i + 1}`, cenaId, ...c }))),
  ]
  return { aula: { ...aula, cenas, cartoes }, usados: usados.size, deOutraArea }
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
  if (completa.deOutraArea.length) return recusar(...completa.deOutraArea)

  // As fontes são as que mandamos, nunca as que a IA escreveu.
  const enviadas = artigos.map(({ id, titulo, revista, ano, url, tipo }) => ({ id, titulo, revista, ano, url, tipo }))
  const conferida = conferirAula({ ...completa.aula, fontes: enviadas }, l)
  return conferida.ok ? { ok: true, valor: { aula: conferida.valor, usados: completa.usados } } : conferida
}
