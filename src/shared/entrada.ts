// O campo único do início: um link de vídeo, um link que não serve ou um assunto para pesquisar.
import { extrairVideoId } from './link'

export type Entrada = { tipo: 'video'; videoId: string } | { tipo: 'link-invalido' } | { tipo: 'pesquisa'; texto: string }

/**
 * Um endereço colado, sem espaços: com "http" ou "www.", um domínio seguido de caminho, ou um domínio
 * comum sozinho. "ASP.NET" e "Socket.io" são nomes: ".net" e ".io" só contam com caminho.
 */
const PARECE_LINK =
  /^(https?:\/\/|www\.)\S*$|^([a-z0-9-]+\.)+(com|org|br|be|tv|edu|gov)(\.br)?(\/\S*)?$|^([a-z0-9-]+\.)+(net|io)(\.br)?\/\S*$/i

export function lerEntrada(bruto: string): Entrada {
  const texto = bruto.trim()
  const videoId = extrairVideoId(texto)
  if (videoId) return { tipo: 'video', videoId }
  return PARECE_LINK.test(texto) ? { tipo: 'link-invalido' } : { tipo: 'pesquisa', texto }
}
