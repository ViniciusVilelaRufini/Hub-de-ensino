import { useRef } from 'react'
import { useMarcador } from './useMarcador'

export function Escolha<T extends string | number>({
  rotulo,
  opcoes,
  valor,
  aoEscolher,
}: {
  rotulo: string
  opcoes: [T, string][]
  valor: T
  aoEscolher: (v: T) => void
}) {
  const grupo = useRef<HTMLDivElement>(null)
  useMarcador(grupo, valor)
  return (
    <div ref={grupo} role="group" aria-label={rotulo} className="escolha">
      {opcoes.map(([v, nome]) => (
        <button key={v} type="button" aria-pressed={v === valor} onClick={() => aoEscolher(v)}>
          {nome}
        </button>
      ))}
    </div>
  )
}
