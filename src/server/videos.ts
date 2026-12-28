// A busca de vídeos pela API oficial do YouTube (YouTube Data API v3). Cota padrão: 100 buscas
// por dia em `search.list`; `videos.list` sai da cota geral. A chave vai no cabeçalho, nunca no
// endereço, e nem ela nem as respostas de erro vão para o log. O que volta é texto não confiável.
import type { Resultado } from '../shared/tipos'
import { limpo } from './artigos'

export type VideoAchado = { videoId: string; titulo: string; canal: string; duracao: number; capa: string }
export type ErroBusca = 'sem-chave' | 'chave-recusada' | 'limite' | 'indisponivel'
type Busca = Resultado<VideoAchado[], ErroBusca>

const BASE = 'https://www.googleapis.com/youtube/v3'
const PRAZO = 10_000
const UM_DIA = 24 * 3600 * 1000
const MAXIMO_GUARDADO = 200

const guardadas = new Map<string, { ate: number; busca: Promise<Busca> }>()
export const esquecerVideos = () => guardadas.clear()

const semDiferencas = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** "PT1H2M3S" em segundos; 0 quando não há (transmissão ao vivo, por exemplo). */
function segundos(duracao: unknown): number {
  const [, d = 0, h = 0, m = 0, s = 0] = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(duracao)) ?? []
  return Number(d) * 86400 + Number(h) * 3600 + Number(m) * 60 + Number(s)
}

class Recusa extends Error {
  readonly tipo: ErroBusca
  constructor(tipo: ErroBusca) {
    super(tipo)
    this.tipo = tipo
  }
}

function tipoDoErro(status: number, motivos: string): ErroBusca {
  if (status === 429 || /quotaExceeded|rateLimitExceeded|dailyLimitExceeded/i.test(motivos)) return 'limite'
  if (status === 401 || status === 403 || /keyInvalid|API_KEY/i.test(motivos)) return 'chave-recusada'
  return 'indisponivel'
}

async function consultar(recurso: string, parametros: Record<string, string>, chave: string, pedir: typeof fetch): Promise<any[]> {
  const resposta = await pedir(`${BASE}/${recurso}?${new URLSearchParams(parametros)}`, {
    headers: { 'x-goog-api-key': chave },
    // Um redirecionamento não pode levar a chave a outro lugar.
    redirect: 'error',
    signal: AbortSignal.timeout(PRAZO),
  })
  if (!resposta.ok) {
    const erro = ((await resposta.json().catch(() => null)) as any)?.error
    const motivos = [...(erro?.errors ?? []), ...(erro?.details ?? [])].map((e) => e?.reason).join(' ')
    throw new Recusa(tipoDoErro(resposta.status, motivos))
  }
  const dados = (await resposta.json()) as any
  if (!Array.isArray(dados?.items)) throw new Recusa('indisponivel')
  return dados.items
}

async function buscar(texto: string, chave: string, pedir: typeof fetch): Promise<Busca> {
  try {
    const achados = await consultar(
      'search',
      { part: 'snippet', type: 'video', videoEmbeddable: 'true', safeSearch: 'strict', relevanceLanguage: 'pt', maxResults: '8', q: texto },
      chave,
      pedir,
    )
    const videos = achados.filter((v) => /^[A-Za-z0-9_-]{11}$/.test(v?.id?.videoId ?? ''))
    if (videos.length === 0) return { ok: true, valor: [] }
    // Sem as durações, os vídeos achados ainda servem.
    const detalhes = await consultar('videos', { part: 'contentDetails', id: videos.map((v) => v.id.videoId).join(',') }, chave, pedir).catch(() => [])
    const duracoes = new Map(detalhes.map((d) => [d.id, segundos(d.contentDetails?.duration)]))
    return {
      ok: true,
      valor: videos.map((v) => ({
        videoId: v.id.videoId,
        titulo: limpo(v.snippet?.title),
        canal: limpo(v.snippet?.channelTitle),
        duracao: duracoes.get(v.id.videoId) ?? 0,
        capa: `https://i.ytimg.com/vi/${v.id.videoId}/mqdefault.jpg`,
      })),
    }
  } catch (erro) {
    return { ok: false, erro: erro instanceof Recusa ? erro.tipo : 'indisponivel' }
  }
}

/** A mesma busca em 24 horas não repete o pedido. Falha não fica guardada. */
export function buscarVideos(texto: string, chave: string, pedir: typeof fetch = fetch): Promise<Busca> {
  const termo = semDiferencas(texto)
  const feita = guardadas.get(termo)
  if (feita && feita.ate > Date.now()) return feita.busca
  const busca = buscar(texto.trim(), chave, pedir).then((r) => {
    if (!r.ok) guardadas.delete(termo)
    return r
  })
  guardadas.delete(termo)
  guardadas.set(termo, { ate: Date.now() + UM_DIA, busca })
  if (guardadas.size > MAXIMO_GUARDADO) guardadas.delete(guardadas.keys().next().value!)
  return busca
}
