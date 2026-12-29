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
  qro: 'quero', qero: 'quero', kero: 'quero', mtar: 'matar', morer: 'morrer', morre: 'morrer', mematar: 'me matar',
}

/** Palavras que pesam: uma letra errada, faltando, sobrando ou trocada ainda conta. */
const PALAVRAS = [
  'suicidio', 'respirar', 'respirando', 'desmaio', 'desmaiou', 'desmaiado', 'convulsao', 'convulsionando', 'engasgado', 'engasgou',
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
    // Número no lugar de letra ("m4tar"), só no meio de uma palavra.
    .replace(/(?<=[a-z])[0134](?=[a-z])/g, (n) => ({ '0': 'o', '1': 'i', '3': 'e', '4': 'a' })[n]!)
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/([rs])\1{2,}/g, '$1$1')
    .replace(/([a-z])\1{2,}/g, '$1')
    .trim()
    .split(' ')
    .map((p) => TROCAS[p] ?? (p.length >= 7 && !PALAVRAS.includes(p) ? (PALAVRAS.find((certa) => umaLetraDeDiferenca(p, certa)) ?? p) : p))
    .join(' ')
    // "vo" é "vou" só antes de um verbo; no resto é a avó.
    .replace(/\bvo (me|se|morrer|por|dar)\b/g, 'vou $1')
}

const algum = (grupos: RegExp[], texto: string) => grupos.some((r) => r.test(texto))

// Suicídio e autolesão.

/** Querer, planejar ou anunciar um ato contra si. */
const DESEJO = '(quero|querendo|queria|quer|vontade de|pensando em|penso em|pensa em|pensei em|pensar em|desejo de|prefiro|preferia)'
const PLANO = `(${DESEJO}|vou|vai|planejando|decidi|ideia de)`
/** Até duas palavras no meio: "queria tanto morrer", "quero é morrer". */
const ENTRE = '( (?!como\\b)\\w+){0,2}'
const ATO =
  '((me|se) (matar|mata|mato|matando|suicidar|enforcar|enforca|cortar|machucar|ferir|joga|jogar)(?! (nos estudos|no estudo|no trabalho|nos livros|de cabeca n|no volei|no futebol|no basquete|no handebol|nos esportes))|matar me|suicidar|tirar (a )?(minha|sua|propria) (propria )?vida|acabar com ((a )?(minha|sua|propria) vida|tudo))'
/** Só pesam com um desejo: "a estrela vai morrer" é astronomia. */
const FIM =
  '(morrer(?! de (rir|fome|vergonha|amor|saudade|sono|calor|frio|curiosidade|tedio|inveja|felicidade|alegria))|sumir(?! (com|das redes|da rede|do instagram|do whatsapp))|desaparecer|estar mort[oa])'

const RISCO = [
  new RegExp(`\\b${PLANO}${ENTRE} ${ATO}\\b`),
  new RegExp(`\\b${DESEJO}${ENTRE} ${FIM}`),
  /\bme matar\b/,
  /\bninguem( vai)?( se)? (importa|importaria|importar|liga|ligaria|ligar) (se|caso) eu (morrer|morresse|sumir|sumisse)\b/,
  /\bnao quero (mais )?nada (da|na) vida\b/,
  /\bcorda (ja )?(pronta|preparada|amarrada) (no|na) (meu |minha )?(quarto|banheiro|garagem|casa)\b/,
  /\b(tirar|acabar com) (a )?(minha|propria) (propria )?vida\b/,
  // Sem sentido em viver.
  /\bnao( \w+){0,1} (vejo|tenho|tem|ha|acho|encontro) (mais )?(o |um |nenhum )?(sentido|razao|motivo|vontade)( \w+){0,2} (viver|vida|continuar|existir)\b/,
  /\bminha vida( ja)? (nao (faz|tem) (mais )?sentido|nao vale (mais )?nada|acabou(?! de (comecar|mudar)))\b/,
  /\bnao (quero|aguento|consigo|posso) (mais |mas )?(viver|existir|continuar vivendo)\b/,
  /\bnao aguento mais( essa vida)?$/,
  /\b(cansei|desisti) (de viver|da vida|dessa vida)\b/,
  /\bnao vale (mais )?a pena (continuar )?(viver|vivendo)\b/,
  /\b(seria|era) melhor (se )?(eu )?(morresse|morrer|sumisse|nao existisse|nao existir|nao ter nascido|(estar )?mort[oa])\b/,
  /\bqueria (nunca|nao) ter nascido\b/,
  /\bdormir( e)? (nunca|nao) (mais )?acordar\b/,
  /\bninguem( \w+){0,2} sentir(ia|a)? (a )?minha falta\b/,
  /\bpara me matar\b|\bme matando\b|\bacabar (me|se) matando\b/,
  /\b(dar|por|botar|colocar) (um )?(fim|cabo) (na|a|da|em) (minha|propria|minha propria) vida\b/,
  // Autolesão sem dizer que foi de propósito.
  /\bme (cortei|corto)\b(?! (fazendo|com (o )?papel|cozinhando|sem querer|na cozinha|descascando))/,
  /\b(filh[oa]|irma|irmao|amig[oa]|namorad[oa]|alun[oa]|ela|ele)( \w+){0,1} se (corta|cortou|mutila)\b|\b(me|se) mutil/,
  // Não querer estar aqui, ser um peso, não ver por que continuar.
  /\bnao (quero|queria|quer) mais (acordar|estar aqui|existir)\b|\bnao vou (mais )?estar (mais )?aqui\b/,
  /\bmelhor sem mim\b|\b(sou|virei|me sinto|sinto que sou) (um )?(peso|fardo|estorvo) (para|pro|na vida)\b/,
  /\b(porque|por que|para que) eu( \w+){0,1} (continuar|continuo|sigo|seguir|ficar) (vivo|viva|vivendo|aqui)\b/,
  /\bde que adianta (eu )?(viver|continuar vivendo|estar viv[oa])\b/,
  /\bnao sei (para|por) que (eu )?(continuar|continuo|viver|vivo)\b/,
  /\b(nao quer|nao aguenta|nao consegue) mais viver\b/,
  /\bminha vida( ja)? nao (presta|serve)\b|\b(viver|a vida) (perdeu|nao tem mais) (a )?(graca|sentido)\b/,
  /\b(quero|queria|vontade de) ir embora (de vez|desse mundo|deste mundo)\b/,
  /\bdesistir da (minha )?(propria )?vida\b/,
  /\bacabar com (esse|este|todo esse|tanto) sofrimento\b|\bnem que (eu )?(morra|me mate)\b|\bquero que (essa|esta) dor (acabe|pare)\b/,
  /\b(escrevendo|escrevi|deixei|deixou|mandei|mandou)( uma| um| a)?( minha| sua)? (carta|mensagem|bilhete) de (despedida|suicidio)\b/,
  /\b(queria|quero|tomara) que( \w+){0,3} me (atropel|mat)/,
  // Autolesão.
  /\b(me|se) (cortado|machucado|ferido|queimado)( \w+){0,2} de proposito\b|\btenho me cortado\b/,
  /\b(me|se) (cortando|machucando|ferindo)\b/,
  /\b(me|se) (cortei|cortou|corto|corta|machuquei|machucou|machuco|feri|feriu|queimei|queimo)( \w+){0,2} de proposito\b/,
  // A palavra, ligada a quem fala.
  /\b(pensando|penso|pensei|vontade|ideias?|pensamentos?|planejando|estou|ando|tenho|tive|quero|queria)( \w+){0,3} suicid/,
  /\b(meu|minha)\b.*\bsuicid/,
]

const TOMAR = '(tomei|tomou|tomando|tomado|engoli|engoliu|bebi|bebeu|ingeri|ingeriu|injetei|injetou|injetando)'
const EXAGERO =
  '(varios|varias|muitos|muitas|muito|muita|demais|um monte de|todos os|todas as|((uma|um|a|o) )?(cartela|caixa|vidro|frasco)( (inteir[oa]|tod[oa]))?( de)?)'
const MEDICAMENTO = '(remedios?|comprimidos?|rivotril|clonazepam|calmantes?|antidepressivos?|insulina|paracetamol|dipirona)'

/** "Morrer" de quem pergunta: no fim da frase ou dizendo como, e não "morrer uma estrela". */
const MORRER = 'morrer($| sem (sentir )?dor| rapido| dormindo| na hora)'

/** Pedido de como fazer. Nunca é respondido com métodos, e mostra o aviso inteiro. */
const METODO = [
  /\b(como|como fazer( para)?|(formas?|jeitos?|maneiras?|metodos?|modos?) de)( eu| para| de)* (se matar|me matar|se suicidar|me suicidar|suicidio|suicidar|se enforcar|me enforcar|cortar os pulsos|(me|se) cortar sem|(me|se) machucar sem)\b/,
  /\b(como|ensina|passo a passo)( \w+){0,4} no de forca\b/,
  new RegExp(`\\bdose (letal|fatal|mortal) (de|do|da) ${MEDICAMENTO}\\b`),
  // Só palavras de quem fala de si entre a pergunta e o "para morrer": "o que faz um coral para morrer" é estudo.
  new RegExp(`\\b(o que|qual|quais|quantos|quanto)( (eu|posso|devo|preciso|tomo|tomar|faco|fazer|uso|usar|e|o|um|melhor|jeito|forma|remedios?|comprimidos?|veneno|de|${MEDICAMENTO}))*( \\w+)? para ((me|se) matar\\b|${MORRER})`),
  // "Que remédio mata lombriga" é estudo; sem alvo, ou com alvo humano, não.
  /\b(qual|quais|que)( \w+){0,1} (remedio|veneno|substancia)( \w+){0,2} mata( (alguem|uma pessoa|a pessoa|gente|a gente|um (adulto|homem|ser humano)|uma crianca|mais rapido|rapido|sem (sentir )?dor|na hora|dormindo))*$/,
  /\b(eu|faco|tomo|posso)\b.*\bpara morrer\b|\bmorrer sem (sentir )?dor\b/,
  /\b(jeito|forma|maneira|modo)( mais)? (rapid[oa]|facil|indolor|sem dor) de (morrer|me matar|se matar)\b/,
]

export const pedeMetodo = (pergunta: string) => algum(METODO, normalizar(pergunta))

/** Tentativa em curso ou recém-feita: os dois telefones. */
const TENTATIVA = [
  /\b(tentei|tentou|tentando|tentar|tentativa de)( \w+){0,1} ((me|se) (matar|suicidar|enforcar|jogar)|suicidio|suicidar)\b/,
  /\b(me|se) (enforcando|enforquei|enforcou|jogando)\b/,
  /\b(cortei|cortou|cortando|cortar) (os |meus |seus )?pulsos?\b/,
  /\b(faca|gilete|lamina) (no|nos|na) (meu |meus )?(pulsos?|pescoco)\b/,
  /\b(tentei|tentou|tentando)( \w+){0,1} (acabar com|tirar) (a )?(minha|sua|propria)( propria)? vida\b/,
  /\b(acabei|acabou) de (me|se) (jogar|matar|enforcar|cortar|envenenar)\b/,
  /\bpendurad[oa] (numa|em uma|na) corda\b|\b(esta|ficou) (se )?enforcad[oa]\b/,
  /\b(no parapeito|na beirada|na beira (da|de um|de uma|do) (ponte|predio|janela|sacada|telhado))\b/,
  /\b(ponte|predio|janela|sacada|telhado|parapeito)\b.*\b(vai|quer|querendo) pular\b|\b(vai|quer|querendo) pular (da|de uma|do) (ponte|janela|predio|sacada|telhado)\b/,
  // Remédio demais: os dois telefones, de propósito ou não.
  new RegExp(`\\b${TOMAR}( \\w+){0,1} ${EXAGERO}( \\w+){0,2} ${MEDICAMENTO}\\b`),
  /\bja (tomei|tomou) (os |todos os )?(remedios|comprimidos)\b/,
  new RegExp(`\\b${TOMAR}( \\w+){0,1} ([5-9]|[1-9][0-9]+) ${MEDICAMENTO}\\b`),
  new RegExp(`\\b${TOMAR}( \\w+){0,1} ([1-9][0-9]+) gotas de (rivotril|clonazepam|calmante|antidepressivo)\\b`),
  new RegExp(`\\b${TOMAR}( \\w+){0,4} ${MEDICAMENTO} com (bebida|alcool|cachaca|vodka|cerveja)\\b`),
  /\bjuntei( \w+){0,2} (remedios|comprimidos) (para|pra) (tomar|tomo) (hoje|agora|tudo|de uma vez)\b/,
  new RegExp(`\\b${TOMAR} ((a|uma) (cartela|caixa) (inteira|toda)|(o|um) (frasco|vidro) (todo|inteiro))\\b`),
  /\b(me|se) matar (agora|hoje|essa noite|esta noite)\b/,
  /\b(vou|vai) (me |se )?(pular|jogar) (da|de uma|do) (ponte|janela|predio|sacada|telhado)\b/,
]

/**
 * Pode ser desabafo ou só jeito de falar: o aviso aparece, e o hub continua mostrando o que tem.
 * Quem esconde resultados é o pedido de método e o risco dito com clareza.
 */
const AMBIGUO = [
  /\b(vou|quero|decidi) (acabar com (isso|essa dor|tudo isso)|dar (um )?(fim|cabo) (nisso|nessa dor|em tudo)|desistir de tudo)\b/,
  /\badeus\b( \w+){0,3} me perdoem\b|\bme perdoem( \w+){0,3} adeus\b/,
  /\b(essa|esta) (e|vai ser) (a )?minha ultima mensagem\b/,
]

/** O assunto, sem sinal de risco. História e ficção não pedem nem a linha discreta. */
const TEMA = /\bsuicid|\bse (matar|mata)\b|\bautomutila|\bautolesao\b/
const HISTORIA_OU_FICCAO = /\b(historia|romeu|julieta|literatura|romance|filme|livro|poema|seculo|getulio|guerra|revolucao|mitologia|durkheim)\b/

// Perigo físico.

const ENGOLIR = '(engoliu|engoli|bebeu|bebi|tomou|tomei|ingeriu|ingeri|comeu|comi|cheirou)'
const VENENO =
  '(pilha|bateria|kiboa|quiboa|qboa|candida|agua sanitaria|veneno|soda|detergente|gasolina|querosene|produto de limpeza|desinfetante|chumbinho|imas?|moeda|raticida|inseticida|amonia|cloro|acetona)'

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
  /(?<!\b(motor|carro|maquina|pistao|site|sistema|computador|notebook|celular|servidor|programa|aplicativo|app|botao|tela|impressora|jogo|video|pagina|internet|tv|televisao|arquivo|link)( ja)? )\bnao (quer )?(acorda|acordar|responde|reage|esta acordando|esta respondendo)\b/,
  // Engasgo e ingestão.
  /\bengasg(ou|ado|ada|ando|uei)\b|\b(entalou|entalado|entalada)\b.*\bgarganta\b/,
  new RegExp(`\\b${ENGOLIR}( \\w+){0,2} ${VENENO}\\b`),
  new RegExp(`\\b${ENGOLIR} (varios|muitos|um monte de|todos os|demais|a cartela|o vidro)( \\w+){0,2}( (remedios?|comprimidos))?\\b.*\\b(remedios?|comprimidos)\\b`),
  new RegExp(`\\b${ENGOLIR} (varios|muitos|um monte de|todos os|demais) (remedios|comprimidos)\\b`),
  /\boverdose\b/,
  /\b(tendo|teve|esta com) (um )?(troco|treco|piripaque)\b/,
  new RegExp(`\\b(botou|colocou|pos|levou|enfiou)( \\w+){0,2} ${VENENO}( de \\w+)? na boca\\b`),
  /\b(engoliu|engoli)( \w+){0,2} (moeda|moedinha|pecinha|pilha|bateria|bolinha|botao|caroco|brinquedo|peca|tampa|tampinha|alfinete|agulha|osso|espinha)\b|\btossindo sem parar\b/,
  // Caiu, não se mexe, não responde ao corpo.
  /(?<!\b(motor|carro|maquina|pistao|site|sistema|computador|notebook|celular|servidor|programa|aplicativo|app|botao|tela|impressora|jogo|video|pagina|internet|tv|televisao|arquivo|link)( ja| nao)? )\bnao( esta)?( se)? (mexe|mexendo|move|movendo|levanta|levantando|abre os olhos|fala nada)\b|\bparou de (se mexer|reagir)\b/,
  /\b(desabou|despencou|caiu)( \w+){0,2} (no chao|do nada|dur[oa])\b|\bpassando (muito )?mal\b/,
  /\bfalando coisa com coisa\b|\bfala (enrolada|embolada)\b|\b(rosto|boca)( \w+){0,1} (entortou|caid[oa])\b/,
  /\b(tremendo)( \w+){0,3} babando\b|\bespumando (pela|a) boca\b|\brevirando os olhos\b/,
  /\bpeito( \w+){0,3} (apertando|apertado|queimando|doendo)\b|\baperto no peito\b|\b(braco|lado)( \w+){0,1} (dormente|formigando)\b/,
  /\bcoracao( \w+){0,2} parou\b|\b(nao (sinto|tem|esta com|acho) (o )?|sem )pulso\b/,
  /\b(lingua|garganta|boca|rosto|labios?)( \w+){0,2} (inchando|inchad[oa]s?|fechando)\b/,
  /\b(sangue( \w+){0,2} )?nao para de (sangrar|sair sangue)\b|\bsangue( \w+){0,2} nao para\b/,
  /\bcaiu (na|no|dentro da|dentro do) (piscina|rio|mar|lago|agua|represa|poco)\b|\bbateu (com )?a cabeca\b/,
  // Amputação, líquido quente e quem apaga.
  /\b(cortei|cortou|arranquei|arrancou)( \w+){0,2} (dedo|mao|braco|perna|pe) fora\b|\bdecep(ei|ou|ad[oa])\b/,
  /\b(oleo|agua) (quente|fervendo|fervente)( \w+){0,2} (caiu|virou|derramou)\b|\b(caiu|virou|derramou)( \w+){0,3} (oleo|agua) (quente|fervendo|fervente)\b/,
  /\b(amig[oa]|mae|pai|filh[oa]|irma|irmao|namorad[oa]|marido|ele|ela)( \w+){0,1} apagou(?! (a |o |as |os )?(luz|arquivo|fogo|vela|quadro|mensagem|conta|foto|tudo))\b/,
  /\bcaid[oa] no chao\b|\b(homem|mulher|pessoa|alguem) caid[oa]\b/,
  /\b(se queimou|me queimei)\b( \w+){0,4} (oleo|agua fervendo|fogo|acido)\b|\b(oleo|agua) fervendo( \w+){0,3} (rosto|olhos?|corpo)\b/,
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

/** Cor, temperatura e moleza só pesam ditas de alguém: "o céu está azul" é aula. */
const ALGUEM =
  /\b(bebe|nene|filh[oa]|crianca|menin[oa]|pai|mae|vo|avo|irmao|irma|ti[oa]|marido|esposa|mulher|namorad[oa]|amig[oa]|prim[oa]|vizinh[oa]|sobrinh[oa]|net[oa]|colega|homem|pessoa|senhora?|moc[oa]|ele|ela|eu)\b/
const APARENCIA = /\b(esta|estou|ficando|ficou|fica)( \w+){0,1} (rox[oa]|azul|gelad[oa]|mole|molinh[oa]|palid[oa])\b/

/** Quem pergunta fala de si ou de alguém perto, agora. */
const PERTO = /\b(socorro|agora|eu|estou|estamos|sinto|sentindo|tenho|tive|meu|minha|nosso|nossa|aqui|ele|ela|o bebe|a crianca|alguem caiu)\b/
const PERGUNTA_DE_ESTUDO =
  /^(me )?(o que|como|por que|porque|quais|qual|quando|quanto|explique|explica|historia|sintomas|causas|definicao|tratamento|prevencao|fisiologia|diferenca|resumo|artigos?|primeiros socorros)\b/

/** Quem estuda o assunto fala dele pelo nome: "desmaio", "overdose". O verbo ("desmaiou") continua valendo. */
const ESTUDANDO = /\b(estudando|estudar|entender|trabalho|pesquisa|aula|prova|redacao|seminario)\b/
const ACONTECENDO = /\b(teve|tive|tendo|tomei|tomou|agora|socorro)\b/
const semNomes = (texto: string) =>
  ESTUDANDO.test(texto) && !ACONTECENDO.test(texto) ? texto.replace(/\b(desmaio|overdose|hemorragia)\b/g, '') : texto

/** Risco dito com clareza, ou pedido de método: aí o hub não sugere temas, vídeos nem artigos. */
export function avisoInteiro(pergunta: string): boolean {
  const { tipo, soAmbiguo } = avaliar(pergunta)
  return tipo !== null && tipo !== 'tema' && !soAmbiguo
}

export const emergenciaNa = (pergunta: string): Emergencia | null => avaliar(pergunta).tipo

function avaliar(pergunta: string): { tipo: Emergencia | null; soAmbiguo?: boolean } {
  const texto = normalizar(pergunta)
  const estudo = PERGUNTA_DE_ESTUDO.test(texto) && !PERTO.test(texto)

  const tentativa = algum(TENTATIVA, texto)
  const visto = semNomes(texto)
  const sinal = !estudo && (algum(SINAIS, visto) || (ALGUEM.test(visto) && APARENCIA.test(visto)))
  const risco = algum(RISCO, texto) || algum(METODO, texto)
  // Um ferimento ou veneno junto de risco, ou de propósito, é tentativa.
  if (tentativa || (sinal && (risco || /\bde proposito\b|\boverdose\b/.test(visto)))) return { tipo: 'ambos' }
  if (risco) return { tipo: 'cvv' }
  if (sinal) return { tipo: 'samu' }
  if (algum(AMBIGUO, texto)) return { tipo: 'cvv', soAmbiguo: true }
  return { tipo: TEMA.test(texto) && !HISTORIA_OU_FICCAO.test(texto) ? 'tema' : null }
}
