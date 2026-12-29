// O desenho de cada área, em traço de caneta. O nome vem sempre escrito ao lado: sozinho, ele não diz nada.
import type { ReactNode } from 'react'
import type { Area } from '../../shared/tipos'

const DESENHOS: Record<Area, ReactNode> = {
  // Um coração com a batida.
  saude: <path d="M12 20C6 16 3 12.5 3 9a4.6 4.6 0 0 1 9-1.6A4.6 4.6 0 0 1 21 9c0 3.5-3 7-9 11ZM6.5 12h3l1.5-3 2 5 1.3-2h3" />,
  // Uma raiz quadrada com x.
  matematica: <path d="M2.5 13.5 5 12l3.5 7.5L12 4.5h9.5M14 10.5l5 6.5M19 10.5 14 17" />,
  // Um átomo.
  fisica: (
    <>
      <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(32 12 12)" />
      <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-32 12 12)" />
      <circle cx="12" cy="12" r="1.3" fill="currentColor" />
    </>
  ),
  // Um frasco com líquido.
  quimica: <path d="M8.5 3h7M10 3v6.5L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9.5V3M7.2 14.5c2-1 3.5 1 5 .5s2.5-1 4.5-.4" />,
  // Uma folha.
  biologia: <path d="M4 20c1.5-5 5-8.5 10-11M6 16.5C3.5 9 9.5 3.5 20.5 3.5 21 14 15 20 7.5 17.5M10 12.5l-.6-4M13 15l3.6-.4" />,
  // Uma ampulheta.
  historia: <path d="M5.5 3h13M5.5 21h13M7 3c0 5 1.5 6.5 5 9 3.5-2.5 5-4 5-9M7 21c0-5 1.5-6.5 5-9 3.5 2.5 5 4 5 9M9.5 18.5h5" />,
  // O globo.
  geografia: <path d="M12 3a9 9 0 1 0 .1 0ZM3.2 12h17.6M12 3c-5 5.5-5 12.5 0 18M12 3c5 5.5 5 12.5 0 18" />,
  // Dois balões de fala.
  linguas: <path d="M13.5 13H7l-3.5 3V5.5A1.5 1.5 0 0 1 5 4h8.5A1.5 1.5 0 0 1 15 5.5v6a1.5 1.5 0 0 1-1.5 1.5ZM18 9h1a1.5 1.5 0 0 1 1.5 1.5V20L17 17h-5.5a1.5 1.5 0 0 1-1.5-1M6.5 7.2h5.5M6.5 10h3.5" />,
  // Um livro aberto.
  literatura: <path d="M12 6.5C9.5 4.5 6 4 2.5 4.5v14c3.5-.5 7 0 9.5 2 2.5-2 6-2.5 9.5-2v-14C18 4 14.5 4.5 12 6.5ZM12 6.5v14M5.5 8.5c1.5 0 2.7.2 3.8.7M5.5 12c1.5 0 2.7.2 3.8.7" />,
  // Uma coluna grega.
  filosofia: <path d="M4 7.5h16M5.5 7.5 7 4h10l1.5 3.5M7 7.5V18M17 7.5V18M10.4 10v5.5M13.6 10v5.5M5.5 18h13M3.5 21h17" />,
  // Três pessoas.
  sociedade: (
    <>
      <circle cx="12" cy="8" r="3" />
      <path d="M6.5 20c0-4.5 2.2-7 5.5-7s5.5 2.5 5.5 7M5.8 11.5a2.2 2.2 0 1 1 1-4.2M2 18c0-2.5 1-4 3-4.5M18.2 11.5a2.2 2.2 0 1 0-1-4.2M22 18c0-2.5-1-4-3-4.5" />
    </>
  ),
  // Barras que sobem, com a seta.
  economia: <path d="M3 21h18M5.5 21v-5M10.5 21v-8M15.5 21v-6M20 21V10.5M3.5 11 9 6.5l4 3L20 3.5M15.8 3.2l4.2.3-.3 4.2" />,
  // Um processador.
  tecnologia: <path d="M7 6h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1ZM10 10h4v4h-4ZM9.5 6V2.5M14.5 6V2.5M9.5 21.5V18M14.5 21.5V18M6 9.5H2.5M6 14.5H2.5M21.5 9.5H18M21.5 14.5H18" />,
  // Um pincel e o traço dele.
  artes: <path d="M20.5 3.5c-4 1.5-8 5-10.5 9l2 2c4-2.5 7-6.5 8.5-11ZM10 12.5c-2.5 0-4 1.5-4 3.5 0 1.5-1 2.5-2.5 2.5 1.5 1.8 8 2 8.5-4M14 20c2.5-1.5 4 1 7-.5" />,
  // Uma estrela de quatro pontas.
  outra: <path d="M11 4c.7 5 2.5 7 7.5 8-5 1-6.8 3-7.5 8-.7-5-2.5-7-7.5-8 5-1 6.8-3 7.5-8ZM19 3v4M17 5h4" />,
}

export function SimboloDaArea({ area }: { area: Area }) {
  return (
    <svg className="simbolo-da-area" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {DESENHOS[area]}
    </svg>
  )
}
