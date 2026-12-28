// O que o navegador não conseguiu guardar (sem espaço): vale enquanto a aba estiver aberta,
// e é o que há de mais novo sobre o vídeo.
import { guardados, type Guardado } from './guardados'

const daAba = new Map<string, Guardado>()

export const aulaEmMemoria = (id: string) => daAba.get(id) ?? null
export const esquecerDaAba = (id: string) => void daAba.delete(id)

/** Guarda no navegador; se não der, fica na aba. */
export function guardarOuManter(registro: Guardado): boolean {
  const guardou = guardados.salvar(registro)
  if (guardou) daAba.delete(registro.legenda.videoId)
  else daAba.set(registro.legenda.videoId, registro)
  return guardou
}
