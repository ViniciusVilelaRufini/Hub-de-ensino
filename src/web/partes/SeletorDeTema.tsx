// O tema do site, em todas as telas.
import { escolherTema, useTema, type EscolhaDeTema } from '../tema'

export function SeletorDeTema() {
  const tema = useTema()
  return (
    <select className="seletor-de-tema" aria-label="Tema" title="Tema" value={tema} onChange={(e) => escolherTema(e.target.value as EscolhaDeTema)}>
      <option value="sistema">Tema: sistema</option>
      <option value="claro">Tema: claro</option>
      <option value="escuro">Tema: escuro</option>
    </select>
  )
}
