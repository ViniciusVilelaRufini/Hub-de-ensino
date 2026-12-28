// Os artigos científicos sobre uma pergunta. O que vem das bases é texto de fora: só texto.
import type { FonteArtigo } from '../../shared/tipos'
import { DadosDoArtigo } from './Fontes'
import { Secao, useParte } from './Parte'

export function Artigos({ texto }: { texto: string }) {
  const parte = useParte<FonteArtigo & { gratuito: boolean }>('artigos', texto)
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
              <a href={a.url} target="_blank" rel="noopener noreferrer">
                {a.titulo}
              </a>
              <DadosDoArtigo artigo={a} />
              {a.gratuito && <span className="gratuito">Acesso gratuito</span>}
            </li>
          ))}
        </ul>
      )}
    </Secao>
  )
}
