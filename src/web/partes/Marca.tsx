// O certo, o errado e o traço curto, riscados a caneta: os mesmos nos exercícios e nas perguntas.
const TRACOS = {
  certo: 'M4 15C8 18 10 21 12 25 16 15 21 8 29 3',
  errado: 'M5 5C12 11 19 17 27 24M26 4C19 11 12 17 6 25',
  traco: 'M4 16C10 11 15 18 21 14 24 12 26 12 28 13',
}

/** Só o desenho, na cor do texto em volta. Quem usa diz o mesmo em palavras. */
export function Marca({ tipo }: { tipo: keyof typeof TRACOS }) {
  return (
    <svg className="marca-a-caneta" data-marca={tipo} viewBox="0 0 32 28" aria-hidden="true">
      <path pathLength={1} d={TRACOS[tipo]} />
    </svg>
  )
}
