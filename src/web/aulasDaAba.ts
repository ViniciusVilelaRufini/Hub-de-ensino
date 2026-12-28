// O que o navegador não conseguiu guardar (sem espaço): vale enquanto a aba estiver aberta.
// Se depois disso outra aba guardou algo, o dela é a base, e sobre ele vai só o que mudou nesta.
import { guardados, type Guardado } from './guardados'
import { aplicar, igual } from './juntar'
import { memoria } from './memoria'

type NaAba = {
  /** O que estava no navegador quando a gravação falhou. */
  base: Guardado | null
  registro: Guardado
  /** A aula foi refeita e os cartões antigos ainda não recomeçaram. */
  zerarCartoes: boolean
}

const daAba = new Map<string, NaAba>()

export function aulaEmMemoria(id: string): Guardado | null {
  const naAba = daAba.get(id)
  if (!naAba) return null
  const { base, registro } = naAba
  const salvo = guardados.ler(id)
  // Estava no navegador e sumiu: foi apagado em outra aba, e a cópia daqui não o traz de volta.
  if (base && !salvo && guardados.sumiu(id)) return null
  if (!salvo || igual(salvo, base)) return registro
  // Sem saber de onde a aba partiu, vale o mais novo da mesma aula; uma aula só da aba não se perde.
  if (!base) return salvo.atualizadoEm > registro.atualizadoEm && igual(salvo.aula, registro.aula) ? salvo : registro
  // Uma aula nova, paga e ainda não guardada, fica; do navegador vêm os momentos e o ponto.
  if (!igual(registro.aula, base.aula)) {
    const { aula, provedor, respostas } = registro
    return { ...aplicar(salvo, base, { ...registro, respostas: base.respostas }, base.aula), aula, provedor, respostas, atualizadoEm: registro.atualizadoEm }
  }
  return { ...aplicar(salvo, base, registro, base.aula), atualizadoEm: registro.atualizadoEm }
}

/** Os vídeos cujo registro mais novo pode estar só nesta aba. */
export const idsDaAba = () => [...daAba.keys()]

export const esquecerDaAba = (id: string) => void daAba.delete(id)

/** Guarda no navegador; se não der, fica na aba. */
export function guardarOuManter(registro: Guardado, { aulaRefeita = false } = {}): boolean {
  const id = registro.legenda.videoId
  const zerarCartoes = aulaRefeita || (daAba.get(id)?.zerarCartoes ?? false)
  const base = guardados.ler(id)
  const guardou = guardados.salvar(registro)
  if (guardou) {
    daAba.delete(id)
    // O conteúdo mudou: os cartões daquele vídeo recomeçam.
    if (zerarCartoes) memoria.removerVideo(id)
  } else daAba.set(id, { base, registro, zerarCartoes })
  return guardou
}
