// O tema do site, em todas as telas.
import { escolherTema, useTema, type EscolhaDeTema } from '../tema'

export function SeletorDeTema() {
  const tema = useTema()
  return (
    <select className="seletor-de-tema" aria-label="Tema" title="Tema" value={tema} onChange={(e) => escolherTema(e.target.value as EscolhaDeTema)}>
      <option value="sistema">Sistema</option>
      <option value="claro">Claro</option>
      <option value="escuro">Escuro</option>
    </select>
  )
}
