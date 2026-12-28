import type { Aula, Cena, Diagrama, FonteArtigo, Legenda, Resultado, Textos } from './tipos'

const vazio = (texto: string) => texto.trim() === ''

/**
 * Confere o que o formato não garante. Devolve uma cópia arrumada (cenas em ordem,
 * sem sobreposição, sem diagramas impossíveis nem fontes inválidas, e com o que é de
 * cena só de Estudante marcado como tal) ou a lista de todos os problemas.
 */
export function validarAula(
  aula: Aula,
  legenda: Pick<Legenda, 'duracao' | 'temTempos'>,
): Resultado<Aula, string[]> {
  const copia = structuredClone(aula)
  const erros: string[] = []
  const exigir = (texto: string, onde: string) => {
    if (vazio(texto)) erros.push(`${onde}: texto em branco`)
  }
  const exigirTextos = (textos: Textos, onde: string, soEstudante = false) => {
    exigir(textos.estudante, `${onde} (estudante)`)
    if (!soEstudante) exigir(textos.curioso, `${onde} (curioso)`)
  }

  arrumarTempos(copia.cenas, legenda, erros)

  copia.fontes = conferirFontes(copia.fontes)
  const idsDeFontes = new Set(copia.fontes.map((fonte) => fonte.id))

  const ids = new Set<string>()
  const soDeEstudante = new Set<string>()
  for (const cena of copia.cenas) {
    const onde = `cena "${cena.id}"`
    exigir(cena.id, `id da ${onde}`)
    if (ids.has(cena.id)) erros.push(`${onde}: id repetido`)
    ids.add(cena.id)
    if (cena.soEstudante) soDeEstudante.add(cena.id)
    cena.fonteIds = [...new Set(cena.fonteIds)].filter((id) => idsDeFontes.has(id))
    exigirTextos(cena.titulo, `título da ${onde}`, cena.soEstudante)
    exigirTextos(cena.explicacao, `explicação da ${onde}`, cena.soEstudante)
    exigirTextos(cena.outroJeito, `outro jeito da ${onde}`, cena.soEstudante)
    if (cena.naVidaReal !== null && vazio(cena.naVidaReal)) cena.naVidaReal = null
    cena.diagrama.curioso = conferirDiagrama(cena.diagrama.curioso)
    cena.diagrama.estudante = conferirDiagrama(cena.diagrama.estudante)
  }

  // Um vídeo sem nada para ensinar volta com tudo vazio, inclusive resumo e mapa.
  if (copia.cenas.length > 0) {
    exigirTextos(copia.resumo, 'resumo')
    exigir(copia.mapa.raiz, 'centro do mapa')
  }

  for (const ramo of copia.mapa.ramos) {
    exigir(ramo.nome, 'nome de ramo do mapa')
    for (const item of ramo.itens) {
      const onde = `item do mapa "${item.nome.estudante}"`
      if (soDeEstudante.has(item.cenaId)) item.soEstudante = true
      exigirTextos(item.nome, onde, item.soEstudante)
      if (!ids.has(item.cenaId)) erros.push(`${onde}: a cena "${item.cenaId}" não existe`)
    }
  }

  copia.perguntas.forEach((pergunta, i) => {
    const onde = `pergunta ${i + 1}`
    exigir(pergunta.texto, onde)
    exigir(pergunta.explicacao, `explicação da ${onde}`)
    pergunta.opcoes.forEach((opcao) => exigir(opcao, `opção da ${onde}`))
    if (pergunta.opcoes.length < 2) erros.push(`${onde}: menos de 2 opções`)
    else if (!Number.isInteger(pergunta.certa) || pergunta.certa < 0 || pergunta.certa >= pergunta.opcoes.length)
      erros.push(`${onde}: a resposta certa não está entre as opções`)
  })

  const idsDeCartoes = new Set<string>()
  for (const cartao of copia.cartoes) {
    const onde = `cartão "${cartao.id}"`
    if (soDeEstudante.has(cartao.cenaId)) cartao.soEstudante = true
    exigir(cartao.id, `id do ${onde}`)
    exigir(cartao.frente, `frente do ${onde}`)
    exigir(cartao.verso, `verso do ${onde}`)
    if (idsDeCartoes.has(cartao.id)) erros.push(`${onde}: id repetido`)
    idsDeCartoes.add(cartao.id)
    if (!ids.has(cartao.cenaId)) erros.push(`${onde}: a cena "${cartao.cenaId}" não existe`)
  }

  const termos = new Set<string>()
  copia.glossario = copia.glossario.filter(({ termo, significado }) => {
    const chave = termo.trim().toLocaleLowerCase('pt-BR')
    if (vazio(termo) || vazio(significado) || termos.has(chave)) return false
    termos.add(chave)
    return true
  })

  return erros.length > 0 ? { ok: false, erro: erros } : { ok: true, valor: copia }
}

/** Ordena as cenas e apara os fins. Altera a lista recebida, que é uma cópia. */
function arrumarTempos(
  cenas: Cena[],
  { duracao, temTempos }: Pick<Legenda, 'duracao' | 'temTempos'>,
  erros: string[],
): void {
  if (!temTempos) {
    for (const cena of cenas) cena.inicio = cena.fim = null
    return
  }

  const comTempo: (Cena & { inicio: number; fim: number })[] = []
  for (const cena of cenas) {
    const { inicio, fim } = cena
    const onde = `cena "${cena.id}"`
    if (inicio === null || fim === null || !Number.isFinite(inicio) || !Number.isFinite(fim))
      erros.push(`${onde}: sem tempo de começo ou de fim`)
    else if (inicio < 0) erros.push(`${onde}: começa antes do vídeo`)
    else if (duracao !== null && inicio >= duracao) erros.push(`${onde}: começa depois do fim do vídeo`)
    else comTempo.push(cena as Cena & { inicio: number; fim: number })
  }

  comTempo.sort((a, b) => a.inicio - b.inicio)
  comTempo.forEach((cena, i) => {
    cena.fim = Math.min(cena.fim, comTempo[i + 1]?.inicio ?? Infinity, duracao ?? Infinity)
    if (cena.inicio >= cena.fim) erros.push(`cena "${cena.id}": termina antes de começar`)
  })
  cenas.sort((a, b) => (a.inicio ?? 0) - (b.inicio ?? 0))
}

/** Só fica o artigo com título e endereço seguro; de id repetido, o primeiro. */
function conferirFontes(fontes: FonteArtigo[]): FonteArtigo[] {
  const vistas = new Set<string>()
  return fontes.filter(({ id, titulo, url }) => {
    if (vazio(titulo) || URL.parse(url)?.protocol !== 'https:' || vistas.has(id)) return false
    vistas.add(id)
    return true
  })
}

/**
 * Um diagrama que não dá para desenhar é melhor não mostrar. Na classificação e no
 * trecho, sai só o que não serve. Altera o diagrama recebido, que é uma cópia.
 */
export function conferirDiagrama(diagrama: Diagrama | null): Diagrama | null {
  if (diagrama?.tipo === 'classificacao') {
    diagrama.grupos = diagrama.grupos.filter((g) => !vazio(g.nome) && cheia(g.exemplos))
  } else if (diagrama?.tipo === 'trecho') {
    const { texto } = diagrama
    diagrama.notas = diagrama.notas.filter(
      (n) => !vazio(n.parte) && !vazio(n.comentario) && texto.includes(n.parte),
    )
  }
  return diagrama && desenhavel(diagrama) ? diagrama : null
}

/** Lista com pelo menos um texto, e nenhum em branco. */
function cheia(textos: string[]): boolean {
  return textos.length > 0 && !textos.some(vazio)
}

function desenhavel(d: Diagrama): boolean {
  switch (d.tipo) {
    case 'passos':
      return cheia(d.itens)
    case 'comparacao':
      return [d.esquerda, d.direita].every((lado) => !vazio(lado.titulo) && cheia(lado.pontos))
    case 'ecg':
      return cheia(d.tracados.map((t) => t.legenda))
    case 'funcao':
      return [d.a, d.b, d.c, d.xMin, d.xMax].every(Number.isFinite) && d.xMin < d.xMax
    case 'conta':
      return cheia(d.linhas) && !vazio(d.resultado)
    case 'partes':
      return !vazio(d.todo) && cheia(d.partes.flatMap((p) => [p.nome, p.descricao]))
    case 'linha-do-tempo':
      return cheia(d.eventos.flatMap((e) => [e.quando, e.oque]))
    case 'ciclo':
      return d.etapas.length >= 3 && cheia(d.etapas.flatMap((e) => [e.nome, e.descricao]))
    case 'causas':
      return !vazio(d.fato) && cheia(d.causas) && cheia(d.consequencias)
    case 'classificacao':
      return !vazio(d.raiz) && d.grupos.length > 0
    case 'trecho':
      return !vazio(d.texto) && d.notas.length > 0
  }
}
