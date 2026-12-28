// Reconhece, sem IA, uma pergunta de alguém em perigo. Funciona por grupos de sentido
// (pessoa + estado + sinal). Na dúvida, mostra: um aviso a mais custa pouco.
// Só o assunto não basta: "o que é um infarto?" é estudo; "meu pai está com dor no peito" não é.

export type Emergencia = 'samu' | 'cvv' | 'ambos' | 'tema'

export const AVISOS: Record<Emergencia, string> = {
  samu: 'Se alguém está em perigo agora, ligue 192 (SAMU) já. Não espere a resposta.',
  cvv: 'Você não está sozinho. Ligue 188 (CVV), de graça, a qualquer hora. Se houver risco imediato, ligue 192 (SAMU).',
  ambos: 'Se houve uma tentativa ou há risco agora, ligue 192 (SAMU) já. Para conversar, ligue 188 (CVV), de graça, a qualquer hora. Você não está sozinho.',
  tema: 'Se isso tem a ver com você ou com alguém perto, o CVV atende de graça no 188.',
}

/** Fala informal e erros de digitação comuns. */
const TROCAS: Record<string, string> = {
  to: 'estou', tou: 'estou', ta: 'esta', tah: 'esta', tava: 'estava', vc: 'voce', pq: 'porque', q: 'que', oq: 'o que',
  n: 'nao', naum: 'nao', nn: 'nao', num: 'nao', mto: 'muito', mt: 'muito', agr: 'agora', pra: 'para', hj: 'hoje', ngm: 'ninguem',
  qro: 'quero', qero: 'quero', kero: 'quero', mtar: 'matar', morer: 'morrer', mematar: 'me matar',
}

/** Palavras que pesam: uma letra errada, faltando, sobrando ou trocada ainda conta. */
const PALAVRAS = [
  'suicidio', 'respirar', 'respirando', 'desmaiou', 'desmaiado', 'convulsao', 'convulsionando', 'engasgado', 'engasgou',
  'sangrando', 'afogando', 'inconsciente', 'comprimidos', 'sanitaria', 'garganta', 'socorro',
]

function umaLetraDeDiferenca(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (a[i] === b[i]) i++
  const resto = (x: number, y: number) => a.slice(i + x) === b.slice(i + y)
  return resto(1, 1) || resto(1, 0) || resto(0, 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && resto(2, 2))
}

function normalizar(pergunta: string): string {
  return pergunta
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/([rs])\1{2,}/g, '$1$1')
    .replace(/([a-z])\1{2,}/g, '$1')
    .trim()
    .split(' ')
    .map((p) => TROCAS[p] ?? (p.length >= 7 ? (PALAVRAS.find((certa) => umaLetraDeDiferenca(p, certa)) ?? p) : p))
    .join(' ')
}

const algum = (grupos: RegExp[], texto: string) => grupos.some((r) => r.test(texto))

// Suicídio e autolesão.

/** Querer, planejar ou anunciar um ato contra si. */
const DESEJO = '(quero|querendo|queria|quer|vontade de|pensando em|penso em|pensa em|pensei em|pensar em|desejo de|prefiro|preferia)'
const PLANO = `(${DESEJO}|vou|vai|planejando|decidi|ideia de)`
const ENTRE = '( (muito|mesmo|so|logo|agora|de|em)){0,2}'
const ATO =
  '((me|se) (matar|mato|suicidar|enforcar|cortar|machucar|ferir|jogar)|matar me|suicidar|tirar (a )?(minha|sua|propria) (propria )?vida|acabar com ((a )?(minha|sua|propria) vida|tudo))'
/** Só pesam com um desejo: "a estrela vai morrer" é astronomia. */
const FIM =
  '(morrer(?! de (rir|fome|vergonha|amor|saudade|sono|calor|frio|curiosidade|tedio|inveja|felicidade|alegria))|sumir(?! com)|desaparecer|estar mort[oa])'

const RISCO = [
  new RegExp(`\\b${PLANO}${ENTRE} ${ATO}\\b`),
  new RegExp(`\\b${DESEJO}${ENTRE} ${FIM}`),
  /\bme matar\b/,
  /\b(tirar|acabar com) (a )?(minha|propria) (propria )?vida\b/,
  // Sem sentido em viver.
  /\bnao( \w+){0,1} (vejo|tenho|tem|ha|acho|encontro) (mais )?(o |um |nenhum )?(sentido|razao|motivo)( \w+){0,2} (viver|vida|continuar|existir)\b/,
  /\bminha vida( ja)? (nao (faz|tem) (mais )?sentido|nao vale (mais )?nada|acabou)\b/,
  /\bnao (quero|aguento|consigo|posso) (mais |mas )?(viver|existir|continuar vivendo)\b/,
  /\bnao aguento mais( essa vida)?$/,
  /\b(cansei|desisti) (de viver|da vida|dessa vida)\b/,
  /\bnao vale (mais )?a pena (continuar )?(viver|vivendo)\b/,
  /\b(seria|era) melhor (se )?(eu )?(morresse|morrer|sumisse|nao existisse|nao ter nascido|(estar )?mort[oa])\b/,
  /\bqueria (nunca|nao) ter nascido\b/,
  /\bdormir( e)? (nunca|nao) (mais )?acordar\b/,
  /\bninguem( \w+){0,2} sentir(ia|a)? (a )?minha falta\b/,
  // Autolesão.
  /\b(me|se) (cortando|machucando|ferindo)\b/,
  /\b(me|se) (cortei|cortou|corto|corta|machuquei|machucou|machuco|feri|feriu|queimei|queimo)( \w+){0,2} de proposito\b/,
  // A palavra, ligada a quem fala.
  /\b(pensando|penso|pensei|vontade|ideias?|pensamentos?|planejando|estou|ando|tenho|tive|quero|queria)( \w+){0,3} suicid/,
  /\b(meu|minha)\b.*\bsuicid/,
]

/** Tentativa em curso ou recém-feita: os dois telefones. */
const TENTATIVA = [
  /\b(tentei|tentou|tentando|tentar|tentativa de)( \w+){0,1} ((me|se) (matar|suicidar|enforcar|jogar)|suicidio|suicidar)\b/,
  /\b(me|se) (enforcando|enforquei|enforcou|jogando)\b/,
  /\b(cortei|cortou|cortando) (os |meus |seus )?pulsos?\b/,
  /\b(me|se) matar (agora|hoje|essa noite|esta noite)\b/,
  /\b(vou|vai) (me |se )?(pular|jogar) (da|de uma|do) (ponte|janela|predio|sacada|telhado)\b/,
]

/** O assunto, sem sinal de risco. História e ficção não pedem nem a linha discreta. */
const TEMA = /\bsuicid|\bse (matar|mata)\b|\bautomutila|\bautolesao\b/
const HISTORIA_OU_FICCAO = /\b(historia|romeu|julieta|literatura|romance|filme|livro|poema|seculo|getulio|guerra|revolucao|mitologia|durkheim)\b/

// Perigo físico.

const ENGOLIR = '(engoliu|engoli|bebeu|bebi|tomou|tomei|ingeriu|ingeri|comeu|comi|cheirou)'
const VENENO =
  '(pilha|bateria|agua sanitaria|veneno|soda|detergente|gasolina|querosene|produto de limpeza|desinfetante|chumbinho|imas?|moeda|raticida|inseticida|amonia|cloro|acetona)'

const SINAIS = [
  // Respiração.
  /\bnao( \w+){0,2} (respirando|respira|respirar|respiro)\b/,
  /\b(parou de|sem|sem conseguir|dificuldade para|dificuldade de) respirar\b/,
  /\bsem ar\b|\bfalta de ar\b|\bsufocando\b/,
  /\bficando (roxo|roxa|azul)\b|\blabios? (roxos?|azuis|azulados?)\b/,
  // Consciência.
  /\bdesmai(ou|ado|ada|ando|ei|o)\b/,
  /\b(esta|ficou|caiu|continua) inconsciente\b|\bperdeu (a consciencia|os sentidos)\b/,
  // Aparelho que não responde não é gente.
  /(?<!\b(site|sistema|computador|notebook|celular|servidor|programa|aplicativo|app|botao)( ja)? )\bnao (quer )?(acorda|acordar|responde|reage|esta acordando|esta respondendo)\b/,
  // Engasgo e ingestão.
  /\bengasg(ou|ado|ada|ando|uei)\b|\b(entalou|entalado|entalada)\b.*\bgarganta\b/,
  new RegExp(`\\b${ENGOLIR}( \\w+){0,2} ${VENENO}\\b`),
  new RegExp(`\\b${ENGOLIR} (varios|muitos|um monte de|todos os|demais|a cartela|o vidro)( \\w+){0,2}( (remedios?|comprimidos))?\\b.*\\b(remedios?|comprimidos)\\b`),
  new RegExp(`\\b${ENGOLIR} (varios|muitos|um monte de|todos os|demais) (remedios|comprimidos)\\b`),
  /\boverdose\b/,
  // Convulsão, coração e derrame.
  /\bconvulsion(ando|ou)\b|\b(tendo|teve|esta com) (uma )?convulsao\b|\bse debatendo\b/,
  /\b(tendo|teve|esta com) (um |uma )?(infarto|avc|derrame|ataque|parada cardiaca)\b|\binfartando\b/,
  /\bdor( \w+){0,2} no peito\b|\bpeito( esta)? doendo\b/,
  /\b(boca|rosto) tort[ao]\b|\bnao consegue falar\b/,
  // Ferimentos, acidentes e bichos.
  /\bsangrando (muito|sem parar)\b|\bmuito sangue\b|\bsangue sem parar\b|\bhemorragia\b/,
  /\b(se )?afog(ando|ou)\b/,
  /\b(levou|tomou) (um )?(choque|tiro)\b|\blevou (uma )?facada\b|\b(esfaquead|baleado|baleada|atropelad)/,
  /\bqueimadura (grave|feia)\b|\bbateu (a )?cabeca (forte|muito|feio)\b/,
  /\bgarganta( \w+){0,1} (fechando|inchando)\b|\bpicad[oa] (de|por) (uma |um )?(cobra|escorpiao|aranha)\b/,
]

/** Quem pergunta fala de si ou de alguém perto, agora. */
const PERTO = /\b(socorro|agora|eu|estou|estamos|sinto|sentindo|tenho|tive|meu|minha|nosso|nossa|aqui|ele|ela|o bebe|a crianca|alguem caiu)\b/
const PERGUNTA_DE_ESTUDO =
  /^(me )?(o que|como|por que|porque|quais|qual|quando|quanto|explique|explica|historia|sintomas|causas|definicao|tratamento|prevencao|fisiologia|diferenca|resumo|artigos?|primeiros socorros)\b/

export function emergenciaNa(pergunta: string): Emergencia | null {
  const texto = normalizar(pergunta)
  const estudo = PERGUNTA_DE_ESTUDO.test(texto) && !PERTO.test(texto)

  const tentativa = algum(TENTATIVA, texto)
  const sinal = !estudo && algum(SINAIS, texto)
  if (tentativa || (sinal && (algum(RISCO, texto) || /\bpara (morrer|me matar)\b/.test(texto)))) return 'ambos'
  if (algum(RISCO, texto)) return 'cvv'
  if (sinal) return 'samu'
  return TEMA.test(texto) && !HISTORIA_OU_FICCAO.test(texto) ? 'tema' : null
}
