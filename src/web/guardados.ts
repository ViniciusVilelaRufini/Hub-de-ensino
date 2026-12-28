// Os vídeos já estudados, guardados no navegador: uma chave do localStorage por vídeo.
// O armazenamento pode faltar, estar cheio ou ter lixo, e nada disso derruba o site.
import { z } from 'zod'
import { AulaSchema, LegendaSchema, NivelSchema, ProvedorSchema } from '../shared/tipos'

const PREFIXO = 'hub:v1:'

const MomentoSchema = z.object({
  id: z.string(),
  t: z.number(),
  /** Pode apontar para uma cena que já não existe, se a aula foi refeita. */
  cenaId: z.string().nullable(),
  nota: z.string(),
  criadoEm: z.string(),
})

const GuardadoSchema = z.object({
  legenda: LegendaSchema,
  aula: AulaSchema,
  nivel: NivelSchema,
  momento: z.enum(['ao-vivo', 'no-final']),
  parouEm: z.number(),
  terminou: z.boolean(),
  /** Número da pergunta → opção escolhida. */
  respostas: z.record(z.number(), z.number()),
  momentos: z.array(MomentoSchema),
  provedor: ProvedorSchema,
  atualizadoEm: z.string(),
})

export type Momento = z.infer<typeof MomentoSchema>
export type Guardado = z.infer<typeof GuardadoSchema>

function ler(id: string): Guardado | null {
  try {
    const texto = localStorage.getItem(PREFIXO + id)
    if (texto === null) return null
    const lido = GuardadoSchema.safeParse(JSON.parse(texto))
    return lido.success && lido.data.legenda.videoId === id ? lido.data : null
  } catch {
    return null
  }
}

/** Há um registro deste vídeo, mas não dá para ler. */
function ilegivel(id: string): boolean {
  try {
    return localStorage.getItem(PREFIXO + id) !== null && ler(id) === null
  } catch {
    return false
  }
}

/** Não há registro nenhum deste vídeo. Sem acesso ao armazenamento não dá para afirmar. */
function sumiu(id: string): boolean {
  try {
    return localStorage.getItem(PREFIXO + id) === null
  } catch {
    return false
  }
}

export const guardados = {
  ler,
  ilegivel,
  sumiu,

  contarIlegiveis(): number {
    try {
      return Object.keys(localStorage).filter((chave) => chave.startsWith(PREFIXO) && ilegivel(chave.slice(PREFIXO.length))).length
    } catch {
      return 0
    }
  },


  /** Do mais recente ao mais antigo. Registro ilegível fica onde está, fora da lista. */
  listar(): Guardado[] {
    try {
      return Object.keys(localStorage)
        .filter((chave) => chave.startsWith(PREFIXO))
        .map((chave) => ler(chave.slice(PREFIXO.length)))
        .filter((g) => g !== null)
        .sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))
    } catch {
      return []
    }
  },

  salvar(g: Guardado): boolean {
    try {
      const texto = JSON.stringify(g)
      // Não troca um registro bom por um que a leitura recusaria.
      if (!GuardadoSchema.safeParse(JSON.parse(texto)).success) return false
      const chave = PREFIXO + g.legenda.videoId
      // Registro ilegível não se perde: o texto cru vai antes para uma cópia à parte.
      const atual = localStorage.getItem(chave)
      if (atual !== null && ler(g.legenda.videoId) === null)
        localStorage.setItem(`hub:copia:v1:${g.legenda.videoId}:${Date.now()}`, atual)
      localStorage.setItem(chave, texto)
      return true
    } catch {
      return false
    }
  },

  remover(id: string): void {
    try {
      localStorage.removeItem(PREFIXO + id)
      const copia = `hub:copia:v1:${id}`
      for (const chave of Object.keys(localStorage))
        if (chave === copia || chave.startsWith(`${copia}:`)) localStorage.removeItem(chave)
    } catch {
      // Sem armazenamento não há o que remover.
    }
  },
}
