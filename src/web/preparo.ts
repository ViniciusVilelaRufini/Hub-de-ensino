// A preparação de uma aula. Fica fora do React: montar a tela de novo (StrictMode,
// voltar a ela) não pode começar uma segunda geração, que é paga.
import type { Aula, Etapa, Legenda, Nivel } from '../shared/tipos'
import { cancelarAula, enviarTranscricao as mandarTranscricao, gerarNoServidor, numeroDePedido, lerConexoes, lerLegenda, type ErroDaLegenda, type FimDaAula } from './api'
import { aulaEmMemoria, esquecerDaAba, guardarOuManter } from './aulasDaAba'
import { guardados, type Guardado } from './guardados'
import { trocarAula } from './refazer'

export type Escolhas = { nivel: Nivel; momento: Guardado['momento']; t: number | null }

export type Motivo = 'longo' | 'sem-tempos' | 'ilegivel'

export type Fase =
  | { fase: 'lendo' }
  | { fase: 'sem-legenda'; aviso?: 'vazia' | 'longa' | 'servidor'; enviando?: boolean }
  | { fase: 'confirmar'; motivos: Motivo[] }
  | { fase: 'gerando'; etapa: Etapa }
  | { fase: 'falhou'; erro: Extract<FimDaAula, { erro: unknown }>['erro']; custoMinimo?: number }
  | { fase: 'recusado'; erro: ErroDaLegenda | 'servidor' }
  | { fase: 'pronta'; aula: Aula; custo: number | null; guardou: boolean; semArtigos?: boolean; guardada?: boolean; removido?: boolean }

export type Preparo = Fase & { id: string; escolhas: Escolhas; legenda?: Legenda; desde: number; refazendo?: boolean }

let atual: Preparo | null = null
let pedido = new AbortController()
const ouvintes = new Set<() => void>()

/** Transcrições coladas: valem enquanto a aba estiver aberta, mesmo saindo da preparação. */
const transcricoes = new Map<string, Legenda>()
export const esquecerTranscricoes = () => transcricoes.clear()
export const transcricaoColada = (id: string) => transcricoes.get(id)

/** O número da geração em andamento, para o "Cancelar". */
let daGeracao = ''
/** Gerando, fechar ou recarregar a aba pede confirmação: a chamada é paga. */
const segurar = (e: BeforeUnloadEvent) => {
  e.preventDefault()
  e.returnValue = ''
}

const HORA = 3600

export const urlDoVideo = (id: string) => `https://www.youtube.com/watch?v=${id}`
export const lerPreparo = () => atual
export { aulaEmMemoria }

export function assinar(ouvinte: () => void) {
  ouvintes.add(ouvinte)
  return () => void ouvintes.delete(ouvinte)
}

function publicar(novo: Preparo | null) {
  atual = novo
  // Registrar de novo o mesmo ouvinte não duplica.
  if (novo?.fase === 'gerando') window.addEventListener('beforeunload', segurar)
  else window.removeEventListener('beforeunload', segurar)
  ouvintes.forEach((o) => o())
}

function ir(fase: Fase) {
  const { id, escolhas, legenda, desde, refazendo } = atual!
  publicar({ id, escolhas, legenda, desde, refazendo, ...fase })
}

/** Interrompe o pedido anterior: a resposta dele, se ainda chegar, é ignorada. */
function novoPedido() {
  pedido.abort()
  pedido = new AbortController()
  return pedido.signal
}

/** O "Cancelar" de propósito: é o único jeito de o servidor parar uma geração. */
export function cancelar() {
  if (atual?.fase === 'gerando' && daGeracao) cancelarAula(daGeracao)
  daGeracao = ''
  pedido.abort()
  publicar(null)
}

export function preparar(id: string, escolhas: Escolhas) {
  if (atual?.id === id && atual.fase !== 'falhou' && atual.fase !== 'recusado') return
  cancelar()
  pedido = new AbortController()
  publicar({ id, escolhas, desde: Date.now(), fase: 'lendo' })
  const colada = transcricoes.get(id)
  if (colada) receber(colada)
  else void ler()
}

/** Uma aula nova para um vídeo já estudado, com a legenda guardada. A antiga fica até a nova estar pronta. */
export function refazer(registro: Guardado) {
  cancelar()
  pedido = new AbortController()
  const { legenda, nivel, momento } = registro
  publicar({ id: legenda.videoId, escolhas: { nivel, momento, t: null }, legenda, desde: Date.now(), refazendo: true, fase: 'gerando', etapa: 'artigos' })
  void gerar()
}

/** Gera de novo sem reler a legenda, quando ela já foi lida. */
export function tentarDeNovo() {
  if (!atual || (atual.fase === 'sem-legenda' && atual.enviando)) return
  publicar({ ...atual, desde: Date.now() })
  if (atual.legenda) void gerar()
  else {
    ir({ fase: 'lendo' })
    void ler()
  }
}

async function ler() {
  const sinal = novoPedido()
  try {
    const r = await lerLegenda(urlDoVideo(atual!.id), sinal)
    if (sinal.aborted) return
    if (r.ok) receber(r.valor)
    else ir(r.erro === 'sem-legenda' ? { fase: 'sem-legenda' } : { fase: 'recusado', erro: r.erro })
  } catch {
    if (!sinal.aborted) ir({ fase: 'recusado', erro: 'servidor' })
  }
}

export async function enviarTranscricao(texto: string) {
  if (atual?.fase !== 'sem-legenda' || atual.enviando) return
  const sinal = novoPedido()
  ir({ fase: 'sem-legenda', enviando: true })
  try {
    const r = await mandarTranscricao(urlDoVideo(atual!.id), texto, sinal)
    if (sinal.aborted) return
    if (r.ok) {
      transcricoes.set(atual!.id, r.valor)
      receber(r.valor)
    } else if (r.erro === 'sem-legenda') ir({ fase: 'sem-legenda', aviso: 'vazia' })
    else if (r.erro === 'legenda-longa') ir({ fase: 'sem-legenda', aviso: 'longa' })
    else ir({ fase: 'recusado', erro: r.erro })
  } catch {
    if (!sinal.aborted) ir({ fase: 'sem-legenda', aviso: 'servidor' })
  }
}

/** Antes de gastar, avisa do que a pessoa talvez não queira pagar. */
function receber(legenda: Legenda) {
  publicar({ ...atual!, legenda })
  const duracao = legenda.duracao ?? Math.max(0, ...legenda.falas.map((f) => f.inicio ?? 0))
  const motivos: Motivo[] = []
  if (duracao > HORA) motivos.push('longo')
  if (!legenda.temTempos) motivos.push('sem-tempos')
  if (guardados.ilegivel(legenda.videoId)) motivos.push('ilegivel')
  if (motivos.length) ir({ fase: 'confirmar', motivos })
  else void gerar()
}

export async function gerar() {
  const sinal = pedido.signal
  const legenda = atual!.legenda!
  ir({ fase: 'gerando', etapa: 'artigos' })
  try {
    const provedor = (await lerConexoes()).find((c) => c.ativa)?.provedor ?? 'claude'
    if (sinal.aborted) return
    const estavaGuardado = !guardados.sumiu(legenda.videoId)
    daGeracao = numeroDePedido()
    const fim = await gerarNoServidor(legenda, (etapa) => !sinal.aborted && ir({ fase: 'gerando', etapa }), sinal, atual!.refazendo, daGeracao)
    if (sinal.aborted) return
    if ('erro' in fim)
      return ir({ fase: 'falhou', erro: fim.erro, ...(fim.peloMenos && fim.custo ? { custoMinimo: fim.custo } : {}) })
    const { nivel, momento } = atual!.escolhas
    // Ao refazer, parte do que está guardado agora: outra aba pode ter salvado um momento.
    // Apagado em outra aba enquanto gerava: a aula paga é guardada como nova.
    const removido = !!atual!.refazendo && estavaGuardado && guardados.sumiu(legenda.videoId)
    if (removido) esquecerDaAba(legenda.videoId)
    const antigo = atual!.refazendo ? (aulaEmMemoria(legenda.videoId) ?? guardados.ler(legenda.videoId)) : null
    const registro: Guardado = antigo ? trocarAula(antigo, fim.aula, provedor) : {
      legenda,
      aula: fim.aula,
      nivel,
      momento,
      parouEm: 0,
      terminou: false,
      respostas: {},
      momentos: [],
      provedor,
      atualizadoEm: new Date().toISOString(),
    }
    const guardou = guardarOuManter(registro, { aulaRefeita: !!antigo })
    transcricoes.delete(legenda.videoId)
    ir({ fase: 'pronta', aula: fim.aula, custo: fim.custo, guardou, semArtigos: fim.semArtigos, guardada: fim.guardada, removido })
  } catch {
    if (!sinal.aborted) ir({ fase: 'falhou', erro: 'servidor' })
  }
}
