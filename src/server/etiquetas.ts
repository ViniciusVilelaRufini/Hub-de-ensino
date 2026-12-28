// Que temas do acervo um texto menciona, pela etiqueta. Sem IA e sem dependências.
// Adaptado de `programa/recorte.py` do repositório Rag-With-Tag (licença MIT, do próprio usuário):
// https://github.com/ViniciusVilelaRufini/Rag-With-Tag

/** Minúsculas, sem acento, pontuação nem plural. */
export function radicais(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[^\x00-\x7f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/(oes|aes)\b/g, 'ao')
    .replace(/ns\b/g, 'm')
    .replace(/([rz])es\b/g, '$1')
    .replace(/(\w{3,})s\b/g, '$1')
    .trim()
}

/** Palavras que estão em quase qualquer texto e não dizem o assunto. */
const COMUNS = new Set(
  radicais(
    'como onde quando quanto quem qual quais porque depois antes agora ainda aqui isso isto esse essa este esta dele dela eles elas ' +
      'entre sobre cada outro outra mesmo muito pouco mais menos tudo toda todo pode podem fazer feito coisa forma modo tipo parte ' +
      'exemplo video aula hoje gente vamos entao tambem sempre nunca primeiro segundo novo nova tempo vida mundo pessoa',
  ).split(' '),
)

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
