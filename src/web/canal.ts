// A conversa entre a janela do vídeo e a dos painéis, separada por vídeo. Só a do vídeo grava.
import { z } from 'zod'
import { NivelSchema } from '../shared/tipos'

const EstadoSchema = z.object({
  t: z.number(),
  nivel: NivelSchema,
  fixadaId: z.string().nullable(),
  /** Os diagramas param junto com o vídeo. */
  tocando: z.boolean(),
  /** Falso em "No final": os painéis só aparecem depois. */
  aoVivo: z.boolean(),
  /** Muda quando a aula é refeita: a outra janela a carrega de novo. */
  aula: z.string().optional(),
})
const ComandoSchema = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('nivel'), nivel: NivelSchema }),
  z.object({ tipo: z.literal('fixar'), cenaId: z.string().nullable() }),
  z.object({ tipo: z.literal('juntar') }),
  z.object({ tipo: z.literal('ola') }),
])
/** `sessao` separa os pares de janelas: duas abas do mesmo vídeo não se misturam. */
const sessao = z.string()
const MensagemSchema = z.union([
  z.object({ de: z.literal('video'), sessao, estado: EstadoSchema }),
  z.object({ de: z.literal('video'), sessao, adeus: z.literal(true) }),
  z.object({ de: z.literal('paineis'), sessao, comando: ComandoSchema }),
])

export type Estado = z.infer<typeof EstadoSchema>
export type Comando = z.infer<typeof ComandoSchema>

export function abrirCanal(videoId: string, sessao = '') {
  // Um navegador sem o canal fica sem a segunda janela, mas não quebra.
  const canal = typeof BroadcastChannel === 'function' ? new BroadcastChannel(`hub:paineis:${videoId}`) : null
  let aberto = true
  let estado: ((e: Estado) => void) | null = null
  let comando: ((c: Comando) => void) | null = null
  let adeus: (() => void) | null = null
  if (canal)
    canal.onmessage = (evento: MessageEvent) => {
      const lida = MensagemSchema.safeParse(evento.data)
      if (!lida.success || lida.data.sessao !== sessao) return
      if (lida.data.de === 'paineis') comando?.(lida.data.comando)
      else if ('estado' in lida.data) estado?.(lida.data.estado)
      else adeus?.()
    }
  const enviar = (mensagem: z.infer<typeof MensagemSchema>) => void (aberto && canal?.postMessage(mensagem))

  return {
    publicar: (e: Estado) => enviar({ de: 'video', sessao, estado: e }),
    despedir: () => enviar({ de: 'video', sessao, adeus: true }),
    comandar: (c: Comando) => enviar({ de: 'paineis', sessao, comando: c }),
    aoAdeus: (f: () => void) => void (adeus = f),
    aoEstado: (f: (e: Estado) => void) => void (estado = f),
    aoComando: (f: (c: Comando) => void) => void (comando = f),
    fechar() {
      aberto = false
      canal?.close()
    },
  }
}
