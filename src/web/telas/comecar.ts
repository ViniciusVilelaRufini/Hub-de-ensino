import { videoPronto } from '../../shared/aulaPronta'
import { lerConexoes } from '../api'
import { guardados } from '../guardados'
import { aulaEmMemoria, preparar, type Escolhas } from '../preparo'
import { registroPronto } from '../registroPronto'
import { navegar } from '../rota'

export function enderecoDePreparo(id: string, { nivel, momento, t }: Escolhas): string {
  const busca = new URLSearchParams({ nivel, momento, ...(t === null ? {} : { t: String(t) }) })
  return `/preparar/${id}?${busca}`
}

const endereco = () => window.location.pathname + window.location.search

/**
 * Leva ao vídeo já estudado, a Conectar IA ou à preparação. Devolve 'servidor' se ele não respondeu.
 * Se a pessoa saiu da tela enquanto esperava, não faz nada: nem a puxa de volta, nem gasta.
 */
export async function comecar(id: string, escolhas: Escolhas): Promise<'servidor' | null> {
  const guardado = guardados.ler(id) ?? aulaEmMemoria(id)
  if (guardado || id === videoPronto.id) {
    const { nivel, momento, t } = escolhas
    guardados.salvar({ ...(guardado ?? registroPronto()), nivel, momento, atualizadoEm: new Date().toISOString() })
    navegar(`/assistir/${id}${t === null ? '' : `?t=${t}`}`)
    return null
  }
  const antes = endereco()
  let conectada: boolean
  try {
    conectada = (await lerConexoes()).some((c) => c.ativa)
  } catch {
    return 'servidor'
  }
  if (endereco() !== antes) return null
  const destino = enderecoDePreparo(id, escolhas)
  if (!conectada) navegar(`/conectar?voltar=${encodeURIComponent(destino)}`)
  else {
    preparar(id, escolhas)
    navegar(destino)
  }
  return null
}
