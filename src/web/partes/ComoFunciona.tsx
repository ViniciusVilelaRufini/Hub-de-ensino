// O que o hub faz, em três passos, com desenhos que se traçam quando a faixa aparece.
import { useNaTela } from './naTela'

const PASSOS = [
  {
    nome: 'Escolha',
    texto: 'Escreva um assunto ou cole um link do YouTube.',
    // Um campo de texto e a lupa.
    tracos: [
      ['', 'M24 30H7q-4 0-4-4V12q0-4 4-4h36q4 0 4 4v6'],
      ['cor-b', 'M10 19h14'],
      ['cor-a', 'M43 29a7 7 0 1 1-14 0a7 7 0 1 1 14 0M41 34l7 7'],
    ],
  },
  {
    nome: 'Assista',
    texto: 'O vídeo toca, e os painéis explicam cada parte.',
    // A tela com o play e, ao lado, o painel.
    tracos: [
      ['', 'M7 7h22q3 0 3 3v24q0 3-3 3H7q-3 0-3-3V10q0-3 3-3z'],
      ['cor-a', 'M14 15v14l11-7z'],
      ['cor-b', 'M38 11h11M38 19h8M38 27h11M38 35h6'],
    ],
  },
  {
    nome: 'Revise',
    texto: 'Cartões e perguntas ajudam a não esquecer.',
    // Dois cartões, um atrás do outro, e o visto.
    tracos: [
      ['', 'M7 15h28q3 0 3 3v18q0 3-3 3H7q-3 0-3-3V18q0-3 3-3z'],
      ['cor-b', 'M12 9q0-4 4-4h28q4 0 4 4v18q0 4-4 4'],
      ['cor-a', 'M13 27l6 6l11-12'],
    ],
  },
] as const

export function ComoFunciona() {
  const { ref, visto } = useNaTela()
  return (
    <section ref={ref} className={visto ? 'como-funciona visto' : 'como-funciona'} aria-labelledby="como-funciona">
      <h2 id="como-funciona">Como funciona</h2>
      <ol>
        {PASSOS.map(({ nome, texto, tracos }) => (
          <li key={nome}>
            <svg viewBox="0 0 52 44" aria-hidden="true">
              {tracos.map(([cor, d]) => (
                <path key={d} className={cor} pathLength={1} d={d} />
              ))}
            </svg>
            <div>
              <h3>{nome}</h3>
              <p>{texto}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
