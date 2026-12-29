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
  if (soSobra(q, PARTE) && /nao|parte|isso|de novo|outro jeito|outra vez/.test(q)) return 'parte'
  return null
}

/** A pergunta aponta para o que está na tela ("o que é isso?", "o que ele disse agora?"). */
export const apontaParaOVideo = (pergunta: string) =>
  /\b(isso|isto|esse|essa|este|esta parte|agora|aqui|ele|ela|eles|elas|parte|trecho|video|aula)\b/.test(simples(pergunta))
