const HOSTS_YOUTUBE = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'])
const HOSTS_SEM_COOKIES = new Set(['youtube-nocookie.com', 'www.youtube-nocookie.com'])
const FORMATO_ID = /^[A-Za-z0-9_-]{11}$/

function lerEndereco(url: string): URL | null {
  const texto = url.trim()
  try {
    // Quem copia o link à mão costuma deixar de fora o "https://".
    const endereco = new URL(texto.includes('://') ? texto : `https://${texto}`)
    return endereco.protocol === 'https:' || endereco.protocol === 'http:' ? endereco : null
  } catch {
    return null
  }
}

/** Devolve o id do vídeo, ou nulo quando o texto não é um link de vídeo do YouTube. */
export function extrairVideoId(url: string): string | null {
  const endereco = lerEndereco(url)
  if (!endereco) return null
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

/** O ponto pedido no link (`?t=90`, `90s`, `1h2m3s` ou `start=`), em segundos. */
export function extrairTempo(url: string): number | null {
  const parametros = lerEndereco(url)?.searchParams
  const texto = parametros?.get('t') ?? parametros?.get('start')
  const partes = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(texto ?? '')
  if (!texto || !partes) return null
  const [, horas = 0, minutos = 0, segundos = 0] = partes
  return Number(horas) * 3600 + Number(minutos) * 60 + Number(segundos)
}
