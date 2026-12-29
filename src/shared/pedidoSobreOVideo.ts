// O que a pessoa pede sobre o vídeo que está vendo, sem dizer de que assunto se trata.

const simples = (texto: string) =>
  texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Palavras que não mudam o pedido ("resume para mim o video, por favor"). */
const RECHEIO = new Set(
  'a o as os um uma de do da dos das me mim pra para eu voce pode poderia quero queria gostaria preciso faz faca fazer da por favor ai entao esse essa este esta deste desta desse dessa nesse nesta video aula conteudo isso tudo todo toda dele dela quais qual sao e que mesmo agora ele ela aqui'.split(' '),
)

const RESUMO = /\b(resum\w*|do que (se )?(fala|trata)|sobre o que (e|fala|trata)|(principais pontos|pontos principais)|(me )?explic\w*(?= .*\b(video|aula)\b))\b/
const PARTE = /\b(nao (entendi|compreendi)( (essa|esta|a|nessa|nesta) parte| isso| nada)?|explic\w*( (essa|esta) parte| isso)?( (de novo|de outro jeito|outra vez))?)\b/

const soSobra = (texto: string, padrao: RegExp) =>
  padrao.test(texto) && texto.replace(padrao, ' ').split(' ').every((p) => !p || RECHEIO.has(p))

export function pedidoSobreOVideo(pergunta: string): 'resumo' | 'parte' | null {
  const q = simples(pergunta)
  if (soSobra(q, RESUMO)) return 'resumo'
  // "explica" sozinho não diz o quê.
  if (soSobra(q, PARTE) && /nao|parte|isso|de novo|outro jeito|outra vez/.test(q))
    // "Não entendi a aula" é ela inteira; "essa parte da aula", só a cena.
    return /\b(video|aula)\b/.test(q) && !/\b(parte|trecho|cena|isso)\b/.test(q) ? 'resumo' : 'parte'
  return null
}

/** Palavras de uma pergunta que não diz o assunto ("por que?", "o que ele disse agora?"). */
const SEM_ASSUNTO = new Set(
  'o a que e isso isto aquilo por porque como assim pode poderia dar um uma exemplo me explica explicar de novo ele ela disse falou dito foi agora aqui esse essa este nesse nessa neste nesta momento quis dizer esta estava falando mostrando significa nao entendi para pra mais outro outra jeito vez entao qual mesmo no na do da'.split(' '),
)

/** A pergunta é sobre o próprio vídeo, e não sobre um assunto que as bases de artigos conheçam. */
export function sobreOProprioVideo(pergunta: string): boolean {
  const q = simples(pergunta)
  return (
    pedidoSobreOVideo(pergunta) !== null ||
    /\b(video|aula|(essa|esta|nessa|nesta|dessa) (parte|cena|trecho)|(ele|ela|professora?) (disse|falou|quis|explicou|mostrou|esta))\b/.test(q) ||
    q.split(' ').every((p) => SEM_ASSUNTO.has(p))
  )
}
