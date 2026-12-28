// O campo único do início: um link de vídeo, um link que não serve ou um assunto para pesquisar.
import { extrairVideoId } from './link'

export type Entrada = { tipo: 'video'; videoId: string } | { tipo: 'link-invalido' } | { tipo: 'pesquisa'; texto: string }

/** Um endereço colado: com "http", "www." ou um domínio seguido de caminho, sem espaços. */
const PARECE_LINK = /^(https?:\/\/|www\.)\S*$|^([a-z0-9-]+\.)+(com|org|net|br|io|be|tv|edu|gov)(\.br)?(\/\S*)?$/i

export function lerEntrada(bruto: string): Entrada {
  const texto = bruto.trim()
  const videoId = extrairVideoId(texto)
  if (videoId) return { tipo: 'video', videoId }
  return PARECE_LINK.test(texto) ? { tipo: 'link-invalido' } : { tipo: 'pesquisa', texto }
}
