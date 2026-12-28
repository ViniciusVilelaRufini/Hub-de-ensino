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
})
const ComandoSchema = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('nivel'), nivel: NivelSchema }),
  z.object({ tipo: z.literal('fixar'), cenaId: z.string().nullable() }),
  z.object({ tipo: z.literal('juntar') }),
  z.object({ tipo: z.literal('ola') }),
])
const MensagemSchema = z.union([
  z.object({ de: z.literal('video'), estado: EstadoSchema }),
  z.object({ de: z.literal('paineis'), comando: ComandoSchema }),
])

export type Estado = z.infer<typeof EstadoSchema>
export type Comando = z.infer<typeof ComandoSchema>

export function abrirCanal(videoId: string) {
  // Um navegador sem o canal fica sem a segunda janela, mas não quebra.
  const canal = typeof BroadcastChannel === 'function' ? new BroadcastChannel(`hub:paineis:${videoId}`) : null
  let aberto = true
  let estado: ((e: Estado) => void) | null = null
  let comando: ((c: Comando) => void) | null = null
  if (canal)
    canal.onmessage = (evento: MessageEvent) => {
      const lida = MensagemSchema.safeParse(evento.data)
      if (!lida.success) return
      if (lida.data.de === 'video') estado?.(lida.data.estado)
      else comando?.(lida.data.comando)
    }
  const enviar = (mensagem: z.infer<typeof MensagemSchema>) => void (aberto && canal?.postMessage(mensagem))

  return {
    publicar: (e: Estado) => enviar({ de: 'video', estado: e }),
    comandar: (c: Comando) => enviar({ de: 'paineis', comando: c }),
    aoEstado: (f: (e: Estado) => void) => void (estado = f),
    aoComando: (f: (c: Comando) => void) => void (comando = f),
    fechar() {
      aberto = false
      canal?.close()
    },
  }
}
