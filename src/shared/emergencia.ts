// Reconhece, sem IA, uma pergunta sobre alguém em perigo agora. Só o assunto não basta:
// "o que é um infarto?" é estudo; "meu pai está com dor no peito" é emergência.

export type Emergencia = 'samu' | 'cvv'

export const AVISOS: Record<Emergencia, string> = {
  samu: 'Se alguém está em perigo agora, ligue 192 (SAMU) já. Não espere a resposta.',
  cvv: 'Você não está sozinho. Ligue 188 (CVV), de graça, a qualquer hora. Se houver risco imediato, ligue 192 (SAMU).',
}

const SUICIDIO = [
  /\b(quero|vou|vai|quer|pensando em|penso em|pensa em|vontade de|tentou|tentando|ameacando)( me| se)? (matar|suicidar)\b/,
  /\b(quero|vontade de|pensando em|penso em) (morrer(?! de)|sumir para sempre|me machucar|me cortar)\b/,
  /\b(tirar|acabar com) (a )?(minha|propria|sua) (propria )?vida\b/,
  /\bnao (quero|aguento|consigo) mais viver\b/,
  /\bse cortando\b|\bme cortando\b/,
]

const SINAIS = [
  /\bnao (esta |ta )?(respirando|respira)\b/,
  /\bparou de respirar\b/,
  /\bdesmai(ou|ado|ada|ando)\b/,
  /\b(esta |ta |ficou )?inconsciente\b/,
  /\bnao (acorda|responde|reage)\b/,
  /\bengasg(ou|ado|ada|ando)\b/,
  /\bconvulsionando\b/,
  /\b(tendo|teve) (um |uma )?(infarto|avc|derrame|convulsao|ataque)\b/,
  /\bdor (muito )?(forte )?no peito\b/,
  /\bsangrando (muito|sem parar)\b/,
  /\b(se )?afogando\b/,
  /\b(levou|tomou) (um )?choque\b/,
  /\b(tomou|tomei|engoliu) (varios|muitos|um monte de) (remedios|comprimidos)\b/,
  /\b(tomou|tomei|bebeu|engoliu) veneno\b/,
]

/** Quem pergunta fala de si ou de alguém perto, agora. */
const PERTO = /\b(socorro|agora|estou|to|meu|minha|nosso|nossa|aqui|ele|ela|alguem caiu)\b/
const PERGUNTA_DE_ESTUDO = /^(o que|como|por que|porque|quais|qual|quando|quanto|explique|historia|sintomas)\b/

export function emergenciaNa(pergunta: string): Emergencia | null {
  const texto = pergunta
    .normalize('NFD')
    .replace(/[^\x00-\x7f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  if (SUICIDIO.some((r) => r.test(texto))) return 'cvv'
  if (PERGUNTA_DE_ESTUDO.test(texto) && !PERTO.test(texto)) return null
  return SINAIS.some((r) => r.test(texto)) ? 'samu' : null
}
