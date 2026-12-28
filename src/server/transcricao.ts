import type { Fala } from '../shared/tipos'

// "0:48", "62:15" ou "1:02:15" no começo da linha, sozinho ou seguido da fala.
const LINHA_COM_TEMPO = /^(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)(?:\s+(.*))?$/

/** Lê a transcrição que a pessoa copiou do YouTube e colou no site. */
export function lerTranscricao(texto: string): { temTempos: boolean; falas: Fala[] } {
  const linhas = texto
    .split(/\r?\n/)
    .map((linha) => linha.trim())
    .filter(Boolean)

  if (!linhas.some((linha) => LINHA_COM_TEMPO.test(linha))) {
    return { temTempos: false, falas: linhas.map((linha) => ({ inicio: null, texto: linha })) }
  }

  // O que vier antes do primeiro tempo fica no começo do vídeo.
  const falas = [{ inicio: 0, texto: '' }]
  for (const linha of linhas) {
    const achado = LINHA_COM_TEMPO.exec(linha)
    if (achado) {
      const [, horas = '0', minutos, segundos, resto = ''] = achado
      const inicio = Number(horas) * 3600 + Number(minutos) * 60 + Number(segundos)
      falas.push({ inicio, texto: resto })
    } else {
      const atual = falas[falas.length - 1]!
      atual.texto = atual.texto ? `${atual.texto} ${linha}` : linha
    }
  }

  return {
    temTempos: true,
    falas: falas.filter((fala) => fala.texto).sort((a, b) => a.inicio - b.inicio),
  }
}
