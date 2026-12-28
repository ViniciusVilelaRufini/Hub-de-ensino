// Que temas do acervo um texto menciona, pela etiqueta. Sem IA e sem dependências.
// Adaptado de `programa/recorte.py` do repositório Rag-With-Tag (licença MIT, do próprio usuário):
// https://github.com/ViniciusVilelaRufini/Rag-With-Tag

import { COMUNS, radicais } from '../shared/radicais'

export { radicais }

export type ComEtiquetas = { titulo: string; etiquetas: string[]; palavras: string[] }

/** As frases do tema que dizem assunto, já em radicais. */
export const frasesDe = (tema: ComEtiquetas) =>
  [...new Set([tema.titulo, ...tema.etiquetas, ...tema.palavras].map(radicais))].filter((f) => f.length > 1 && !COMUNS.has(f))

/**
 * Os temas cujas frases aparecem inteiras no texto, primeiro os de mais palavras em comum.
 * Uma pergunta curta ("fotossíntese") também acha o tema que a traz dentro de uma frase maior.
 */
export function encontrar<T extends ComEtiquetas>(temas: T[], texto: string, limite = 12): T[] {
  const alvo = ` ${radicais(texto)} `
  const perguntadas = alvo.split(' ').filter((p) => p.length > 2 && !COMUNS.has(p))
  return temas
    .map((tema) => {
      const frases = frasesDe(tema)
      const peso = frases.reduce((soma, f) => (alvo.includes(` ${f} `) ? soma + f.split(' ').length : soma), 0)
      const todas = ` ${frases.join(' ')} `
      const contida = perguntadas.length > 0 && perguntadas.every((p) => todas.includes(` ${p} `))
      return { tema, peso: peso || (contida ? 1 : 0) }
    })
    .filter((a) => a.peso > 0)
    .sort((a, b) => b.peso - a.peso)
    .slice(0, limite)
    .map((a) => a.tema)
}

/** O começo de uma pergunta, que não ajuda a achar artigo: "o que é a …", "como funciona o …". */
const PALAVRAS_DE_PERGUNTA = new Set(
  'o a os as um uma que qual quais como por porque quando onde quem é são funciona funcionam serve significa acontece do da de sobre'.split(' '),
)
export function semPergunta(q: string): string {
  const palavras = q.replace(/[?!]+\s*$/, '').split(/\s+/)
  const inicio = palavras.findIndex((p) => !PALAVRAS_DE_PERGUNTA.has(p.toLowerCase()))
  return inicio < 0 ? q : palavras.slice(inicio).join(' ')
}

