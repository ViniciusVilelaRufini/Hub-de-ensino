// As chamadas ao servidor do hub. Quando ele não responde como esperado, lançam `SemServidor`.
import { ArtigoExplicadoSchema, RespostaEstudoSchema, type ArtigoExplicado, type Contexto, type RespostaEstudo } from '../shared/tipos'
import { ChaveInvalida } from '../shared/chaves'
import {
  ativarChaveNuvem,
  cabecalhosNuvem,
  ehNuvem,
  lerYoutubeNuvem,
  listarChavesNuvem,
  removerChaveNuvem,
  removerYoutubeNuvem,
  salvarChaveNuvem,
  salvarYoutubeNuvem,
} from './chavesNuvem'
import { anotarPlano } from './plano'
import type { Area, Aula, RespostaSalva, Conexao, ErroAula, ErroIA, ErroLegenda, Etapa, Legenda, LinhaDaAula, Provedor, Resultado, Uso } from '../shared/tipos'

export class SemServidor extends Error {}

/** Recusas que a tela sabe explicar, além das do YouTube. */
export type ErroDaLegenda = ErroLegenda | 'legenda-longa'

export type FimDaAula = { aula: Aula; uso: Uso; custo: number | null; semArtigos?: true; guardada?: true } | { erro: ErroAula | 'legenda-longa' | 'servidor'; custo?: number | null; peloMenos?: true }

const artigosDaNuvem = new Map<string, Record<string, unknown>>()

async function pedir(caminho: string, corpo?: unknown, sinal?: AbortSignal, metodo = 'POST'): Promise<Response> {
  const extras = cabecalhosNuvem()
  const envio =
    corpo === undefined
      ? Object.keys(extras).length > 0
        ? { headers: extras }
        : {}
      : { method: metodo, headers: { 'Content-Type': 'application/json', ...extras }, body: JSON.stringify(corpo) }
  try {
    return await fetch(caminho, { ...envio, signal: sinal })
  } catch {
    throw new SemServidor()
  }
}

async function json(resposta: Response): Promise<any> {
  try {
    return await resposta.json()
  } catch {
    throw new SemServidor()
  }
}

export async function lerConexoes(): Promise<Conexao[]> {
  if (ehNuvem()) {
    const dados = listarChavesNuvem()
    anotarPlano(dados)
    return dados
  }
  const dados = await json(await pedir('/api/conexoes'))
  if (Array.isArray(dados)) anotarPlano(dados)
  if (!Array.isArray(dados)) throw new SemServidor()
  return dados
}

async function legenda(caminho: string, corpo: unknown, sinal: AbortSignal): Promise<Resultado<Legenda, ErroDaLegenda>> {
  const dados = await json(await pedir(caminho, corpo, sinal))
  // "falha" é o servidor dizendo que ele mesmo quebrou.
  if (typeof dados?.ok !== 'boolean' || dados.erro === 'falha') throw new SemServidor()
  return dados
}

export const lerLegenda = (url: string, sinal: AbortSignal) => legenda('/api/legenda', { url }, sinal)

/** O título do vídeo, sem custo; nulo se não deu para saber. */
export async function lerTitulo(url: string): Promise<string | null> {
  try {
    const dados = await json(await pedir('/api/video', { url }))
    return dados.ok ? String(dados.valor.titulo) || null : null
  } catch {
    return null
  }
}

export const enviarTranscricao = (url: string, texto: string, sinal: AbortSignal) =>
  legenda('/api/transcricao', { url, texto }, sinal)

/** Pede a aula e acompanha as etapas, uma linha de JSON por vez. */
export async function gerarNoServidor(
  l: Legenda,
  aoAvancar: (etapa: Etapa) => void,
  sinal: AbortSignal,
  /** Uma aula nova, sem usar a pronta nem o acervo. */
  refazer?: boolean,
  /** O número do clique: é por ele que o "Cancelar" para o pedido. */
  pedido?: string,
): Promise<FimDaAula> {
  const resposta = await pedir('/api/aula', { legenda: l, pedido, ...(refazer ? { refazer } : {}) }, sinal)
  if (!resposta.ok) {
    const { erro } = await json(resposta)
    return { erro: erro === 'legenda-longa' ? erro : 'servidor' }
  }
  const leitor = resposta.body!.getReader()
  const texto = new TextDecoder()
  let sobra = ''
  for (;;) {
    const { done, value } = await leitor.read()
    if (done) throw new SemServidor()
    const linhas = (sobra + texto.decode(value, { stream: true })).split('\n')
    sobra = linhas.pop()!
    for (const linha of linhas) {
      if (!linha) continue
      const dados = JSON.parse(linha) as LinhaDaAula
      if (!('etapa' in dados)) return dados
      aoAvancar(dados.etapa)
    }
  }
}

export type MudancaDeConexao = { ok: true; valor: Conexao[]; aviso?: string } | { ok: false; erro: string; mensagem?: string }

export async function mudarConexao(
  acao: 'chave' | 'login' | 'ativar' | 'remover',
  corpo: { provedor: Provedor; chave?: string },
): Promise<MudancaDeConexao> {
  if (ehNuvem()) {
    try {
      const valor =
        acao === 'chave' && typeof corpo.chave === 'string'
          ? salvarChaveNuvem(corpo.provedor, corpo.chave)
          : acao === 'ativar'
            ? ativarChaveNuvem(corpo.provedor)
            : acao === 'remover'
              ? removerChaveNuvem(corpo.provedor)
              : null
      if (!valor) return { ok: false, erro: 'pedido-invalido', mensagem: 'Essa opção só funciona rodando no computador.' }
      anotarPlano(valor)
      return { ok: true, valor }
    } catch (erro) {
      if (erro instanceof ChaveInvalida) return { ok: false, erro: 'chave-invalida', mensagem: erro.message }
      return { ok: false, erro: 'pedido-invalido' }
    }
  }
  const dados = await json(await pedir(`/api/conexoes/${acao}`, corpo))
  if (typeof dados?.ok !== 'boolean' || dados.erro === 'falha') throw new SemServidor()
  if (dados.ok) anotarPlano(dados.valor)
  return dados
}

export type EstadoDoChatGPT = { situacao: string; motivo: string | null; conectada: boolean; registrada?: boolean; aviso?: string }

export async function lerChatGPT(): Promise<EstadoDoChatGPT> {
  if (ehNuvem()) return { situacao: 'desligado', motivo: null, conectada: false }
  const dados = await json(await pedir('/api/chatgpt'))
  if (typeof dados?.situacao !== 'string') throw new SemServidor()
  return dados
}

export async function comecarChatGPT(outraConta = false): Promise<string> {
  const dados = await json(await pedir('/api/chatgpt/comecar', outraConta ? { outraConta } : {}))
  if (typeof dados?.url !== 'string') throw new SemServidor()
  return dados.url
}

export const cancelarChatGPT = () => pedir('/api/chatgpt/cancelar', {})

export async function testarConexao(provedor: Provedor): Promise<Resultado<null, ErroIA>> {
  const dados = await json(await pedir('/api/conexoes/testar', { provedor }))
  if (typeof dados?.ok !== 'boolean' || dados.erro === 'falha') throw new SemServidor()
  return dados
}

type ChaveDoYoutube = { final: string | null }

export async function lerChaveYoutube(): Promise<ChaveDoYoutube> {
  if (ehNuvem()) return lerYoutubeNuvem()
  const dados = await json(await pedir('/api/conexoes/youtube'))
  if (dados?.final !== null && typeof dados?.final !== 'string') throw new SemServidor()
  return dados
}

/** O "Cancelar" da preparação. Só sair da tela não chama isto: a aula paga termina. */
export const cancelarAula = (pedido: string) => void pedir('/api/aula/cancelar', { pedido }, new AbortController().signal).catch(() => {})

/** Sem gastar: esta aula já está guardada no hub, ou sendo preparada? */
export async function consultarAula(videoId: string, legenda: Legenda | undefined, sinal: AbortSignal): Promise<'guardada' | 'andando' | 'nova'> {
  const dados = await json(await pedir('/api/aula/guardada', { videoId, legenda }, sinal))
  if (!['guardada', 'andando', 'nova'].includes(dados?.estado)) throw new SemServidor()
  return dados.estado
}

export async function lerRespostas(): Promise<RespostaSalva[]> {
  const dados = await json(await pedir('/api/respostas'))
  if (!Array.isArray(dados?.valor)) throw new SemServidor()
  return dados.valor.filter((r: RespostaSalva) => typeof r?.pergunta === 'string' && RespostaEstudoSchema.safeParse(r.resposta).success)
}

export async function lerAvisoDasConexoes(): Promise<string | null> {
  if (ehNuvem()) return null
  const dados = await json(await pedir('/api/conexoes/aviso'))
  return typeof dados?.aviso === 'string' ? dados.aviso : null
}

/** `null` apaga a chave guardada. */
export async function mudarChaveYoutube(chave: string | null): Promise<{ ok: true; valor: ChaveDoYoutube } | { ok: false; mensagem?: string }> {
  if (ehNuvem()) {
    try {
      return { ok: true, valor: chave === null ? removerYoutubeNuvem() : salvarYoutubeNuvem(chave) }
    } catch (erro) {
      if (erro instanceof ChaveInvalida) return { ok: false, mensagem: erro.message }
      return { ok: false }
    }
  }
  const dados = await json(await pedir('/api/conexoes/youtube', chave === null ? {} : { chave }, undefined, chave === null ? 'DELETE' : 'PUT'))
  if (typeof dados?.ok !== 'boolean' || dados.erro === 'falha') throw new SemServidor()
  return dados
}

export type TemaDoHub = {
  id: string
  titulo: string
  materia?: Area
  texto: { curioso: string; estudante: string }
  termos: { termo: string; significado: string }[]
  videoId: string
}

export type ItemDoHub = TemaDoHub | (RespostaSalva & { tipo: 'resposta' })

/** Uma parte da pesquisa, pedida e mostrada sem depender das outras. */
export async function pesquisar<T, E = never>(parte: 'hub' | 'videos' | 'artigos', q: string, sinal: AbortSignal) {
  const dados = await json(await pedir(`/api/pesquisa/${parte}?${new URLSearchParams({ q })}`, undefined, sinal))
  if (typeof dados?.ok !== 'boolean') throw new SemServidor()
  if (parte === 'artigos' && dados.ok && Array.isArray(dados.valor)) {
    for (const a of dados.valor as Array<{ url?: string }>) if (a?.url) artigosDaNuvem.set(a.url, a)
  }
  return dados as Resultado<T[], E | 'indisponivel'> & { incompleto?: true }
}

export type FimDaPergunta = ({ ok: true; valor: RespostaEstudo } | { ok: false; erro: ErroAula; peloMenos?: true }) & { custo?: number }

export async function perguntar(pergunta: string, contexto: Contexto, deNovo: boolean, sinal: AbortSignal, pedido: string): Promise<FimDaPergunta> {
  const dados = await json(await pedir('/api/pergunta', { pergunta, contexto, deNovo, pedido }, sinal))
  if (dados?.ok === true) {
    const lida = RespostaEstudoSchema.safeParse(dados.valor)
    if (lida.success) return { ok: true, valor: lida.data, custo: dados.custo }
  } else if (dados?.ok === false && typeof dados.erro === 'string' && dados.erro !== 'falha') return dados
  throw new SemServidor()
}

/** Pede ao servidor para esquecer a aula pronta e os temas de um vídeo removido. */
export async function esquecerNoServidor(videoId: string): Promise<void> {
  await pedir(`/api/acervo/${videoId}`, {}, undefined, 'DELETE')
}

export type FimDoArtigo = ({ ok: true; valor: ArtigoExplicado } | { ok: false; erro: ErroAula | 'artigo-desconhecido' }) & { custo?: number }

export async function entenderArtigo(url: string, sinal: AbortSignal, pedido: string): Promise<FimDoArtigo> {
  const artigo = ehNuvem() ? artigosDaNuvem.get(url) : undefined
  const dados = await json(await pedir('/api/artigo/entender', { url, pedido, ...(artigo ? { artigo } : {}) }, sinal))
  if (dados?.ok === true) {
    const lida = ArtigoExplicadoSchema.safeParse(dados.valor)
    if (lida.success) return { ok: true, valor: lida.data, custo: dados.custo }
  } else if (dados?.ok === false && typeof dados.erro === 'string' && dados.erro !== 'falha') return dados
  throw new SemServidor()
}

/** Um número por clique: é por ele que o "Cancelar" de uma aba não desfaz o pedido de outra. */
export const numeroDePedido = () => Math.random().toString(36).slice(2, 12)

/** O "Cancelar" de propósito: o servidor para o pedido à IA. Sair da tela não chama isto. */
export const cancelarPedido = (o: 'pergunta' | 'artigo', corpo: object) =>
  void pedir(`/api/${o}/cancelar`, corpo, new AbortController().signal).catch(() => {})

export async function lerComandoDoLogin(): Promise<string> {
  if (ehNuvem()) return ''
  const dados = await json(await pedir('/api/conexoes/comando-do-login'))
  if (typeof dados?.comando !== 'string') throw new SemServidor()
  return dados.comando
}
