// Os momentos salvos: confirmação animada, lista, anotação, edição e exclusão.
import { useState } from 'react'
import type { Aula, Nivel } from '../../shared/tipos'
import type { Momento } from '../guardados'
import { emMinutos } from '../partes/tempo'

/** O texto se escreve letra por letra; quem usa leitor de tela o recebe inteiro. */
function Escrevendo({ texto }: { texto: string }) {
  return (
    <>
      <span className="so-leitor">{texto}</span>
      <span className="escrevendo" aria-hidden="true">
        {[...texto].map((letra, i) => (
          <span key={i} style={{ animationDelay: `${i * 30}ms` }}>
            {letra}
          </span>
        ))}
      </span>
    </>
  )
}

export function Momentos({
  momentos,
  aula,
  nivel,
  novoId,
  aoIr,
  aoAnotar,
  aoApagar,
}: {
  momentos: Momento[]
  aula: Aula
  nivel: Nivel
  /** Momento recém-salvo, já aberto para a anotação opcional. */
  novoId: string | null
  aoIr: (t: number) => void
  aoAnotar: (id: string, nota: string) => void
  aoApagar: (id: string) => void
}) {
  const [editando, setEditando] = useState<string | null>(null)
  const [visto, setVisto] = useState<string | null>(null)
  const [apagando, setApagando] = useState<string | null>(null)
  if (novoId !== visto) {
    setVisto(novoId)
    setEditando(novoId)
  }
  const novo = momentos.find((m) => m.id === novoId)

  return (
    <section className="momentos" aria-label="Momentos salvos">
      {novo && (
        <div key={novo.id} role="status" className="momento-salvo">
          <p>
            <Escrevendo texto={`Momento salvo em ${emMinutos(novo.t)}.`} />
          </p>
          <svg viewBox="0 0 200 8" aria-hidden="true">
            <path pathLength={1} d="M2 5C40 1 70 7 110 4S170 2 198 5" />
          </svg>
        </div>
      )}
      {momentos.length > 0 && (
        <ul>
          {momentos.map((momento) => {
            const tempo = emMinutos(momento.t)
            const cena = aula.cenas.find((c) => c.id === momento.cenaId)
            return (
              <li key={momento.id} className={momento.id === novoId ? 'chegando' : ''}>
                <button type="button" className="botao-leve" aria-label={`Ir para o momento de ${tempo}`} onClick={() => aoIr(momento.t)}>
                  {tempo}
                </button>
                <span className="momento-texto">
                  <strong>{cena?.titulo[nivel] ?? 'Fora de uma cena'}</strong>
                  {editando === momento.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        setEditando(null)
                      }}
                    >
                      {/* Guarda a cada mudança: sair da página ou salvar outro momento não perde o texto. */}
                      <input
                        defaultValue={momento.nota}
                        aria-label="Anotação (opcional)"
                        placeholder="Anotação (opcional)"
                        // Aparar o que se guarda não mexe no campo, que não é controlado.
                        onChange={(e) => aoAnotar(momento.id, e.target.value.trim())}
                      />
                      <button type="submit" className="botao-leve">
                        Guardar anotação
                      </button>
                    </form>
                  ) : (
                    momento.nota && <span>{momento.nota}</span>
                  )}
                </span>
                {editando !== momento.id && (
                  <button type="button" className="botao-leve" onClick={() => setEditando(momento.id)}>
                    Editar
                  </button>
                )}
                <button
                  type="button"
                  className="botao-leve"
                  onClick={() => (apagando === momento.id ? aoApagar(momento.id) : setApagando(momento.id))}
                  onBlur={() => setApagando(null)}
                >
                  {apagando === momento.id ? 'Confirmar exclusão' : 'Apagar'}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
