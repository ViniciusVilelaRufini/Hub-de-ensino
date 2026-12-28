// Os artigos científicos sobre uma pergunta. O que vem das bases é texto de fora: só texto.
import type { FonteArtigo } from '../../shared/tipos'
import { DadosDoArtigo, TituloDoArtigo } from './Fontes'
import { Secao, useParte } from './Parte'

export function Artigos({ texto, vez }: { texto: string; vez?: number }) {
  const parte = useParte<FonteArtigo & { gratuito: boolean }>('artigos', texto, vez)
  return (
    <Secao nome="Artigos">
      {parte === null ? (
        <p>Buscando artigos…</p>
      ) : 'erro' in parte ? (
        <p>Não deu para buscar os artigos agora.</p>
      ) : parte.itens.length === 0 ? (
        <p>Nenhum artigo encontrado.</p>
      ) : (
        <ul className="achados-de-artigo">
          {parte.itens.map((a) => (
            <li key={a.id}>
              <TituloDoArtigo artigo={a} />
              <DadosDoArtigo artigo={a} />
              {a.gratuito && <span className="gratuito">Acesso gratuito</span>}
            </li>
          ))}
        </ul>
      )}
      {parte !== null && !('erro' in parte) && parte.incompleto && (
        <p className="nota-discreta">Uma das bases não respondeu: o resultado pode estar incompleto.</p>
      )}
    </Secao>
  )
}
