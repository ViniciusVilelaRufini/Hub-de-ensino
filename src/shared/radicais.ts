// A mesma forma de comparar palavras no servidor e no site.

/** Minúsculas, sem acento, pontuação nem plural. */
export function radicais(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[^\x00-\x7f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/(oes|aes)\b/g, 'ao')
    .replace(/ns\b/g, 'm')
    // industriais, papéis, anzóis: exige duas letras antes, para não mexer em "mais" e "seis".
    .replace(/(\w{2,})([aeo])is\b/g, '$1$2l')
    .replace(/([rz])es\b/g, '$1')
    .replace(/(\w{3,})s\b/g, '$1')
    .trim()
}

/** Palavras que estão em quase qualquer texto e não dizem o assunto. */
export const COMUNS: ReadonlySet<string> = new Set(
  radicais(
    'como onde quando quanto quem qual quais porque depois antes agora ainda aqui isso isto esse essa este esta dele dela eles elas ' +
      'entre sobre cada outro outra mesmo muito pouco mais menos tudo toda todo pode podem fazer feito coisa forma modo tipo parte ' +
      'exemplo video aula hoje gente vamos entao tambem sempre nunca primeiro segundo novo nova tempo vida mundo pessoa ' +
      // Ligação, em português e em espanhol.
      'que foi foram sao ser dos das nos nas uma umas uns para pra por com sem seu sua los las del una unos unas como cual cuales ' +
      'quien fue son cuando donde porque pero',
  ).split(' '),
)
