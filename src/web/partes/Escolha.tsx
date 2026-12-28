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
  return (
    <div role="group" aria-label={rotulo} className="escolha">
      {opcoes.map(([v, nome]) => (
        <button key={v} type="button" aria-pressed={v === valor} onClick={() => aoEscolher(v)}>
          {nome}
        </button>
      ))}
    </div>
  )
}
