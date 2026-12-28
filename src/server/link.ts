const HOSTS_YOUTUBE = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'])
const HOSTS_SEM_COOKIES = new Set(['youtube-nocookie.com', 'www.youtube-nocookie.com'])
const FORMATO_ID = /^[A-Za-z0-9_-]{11}$/

/** Devolve o id do vídeo, ou nulo quando o texto não é um link de vídeo do YouTube. */
export function extrairVideoId(url: string): string | null {
  const texto = url.trim()
  let endereco: URL
  try {
    // Quem copia o link à mão costuma deixar de fora o "https://".
    endereco = new URL(texto.includes('://') ? texto : `https://${texto}`)
  } catch {
    return null
  }
  if (endereco.protocol !== 'https:' && endereco.protocol !== 'http:') return null

  const id = idNoEndereco(endereco)
  return id !== null && FORMATO_ID.test(id) ? id : null
}

function idNoEndereco({ hostname, pathname, searchParams }: URL): string | null {
  const [primeiro = '', segundo = '', ...resto] = pathname.split('/').filter(Boolean)

  if (hostname === 'youtu.be') return segundo ? null : primeiro
  if (!HOSTS_YOUTUBE.has(hostname) && !HOSTS_SEM_COOKIES.has(hostname)) return null
  if (primeiro === 'watch' && !segundo) return searchParams.get('v')
  if (['shorts', 'embed', 'live', 'v'].includes(primeiro) && resto.length === 0) return segundo
  return null
}
