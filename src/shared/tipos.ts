import { z } from 'zod'

export const FalaSchema = z.object({
  /** Segundos desde o começo do vídeo; nulo quando a transcrição não tem tempos. */
  inicio: z.number().nonnegative().nullable(),
  texto: z.string(),
})

export const LegendaSchema = z.object({
  videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
  titulo: z.string(),
  duracao: z.number().positive().nullable(),
  idioma: z.string(),
  temTempos: z.boolean(),
  falas: z.array(FalaSchema),
})

export const ErroLegendaSchema = z.enum([
  'link-invalido',
  'video-bloqueado',
  'video-indisponivel',
  'sem-legenda',
  'limite',
])

export type Fala = z.infer<typeof FalaSchema>
export type Legenda = z.infer<typeof LegendaSchema>
export type ErroLegenda = z.infer<typeof ErroLegendaSchema>
export type Resultado<T, E> = { ok: true; valor: T } | { ok: false; erro: E }
