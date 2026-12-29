// Os artigos científicos sobre uma pergunta. O que vem das bases é texto de fora: só texto.
import type { FonteArtigo } from '../../shared/tipos'
import { EntenderArtigo } from './EntenderArtigo'
import { Esqueleto } from './Esqueleto'
import { DadosDoArtigo, TituloDoArtigo } from './Fontes'
import { Secao, useParte } from './Parte'

export function Artigos({ texto, vez }: { texto: string; vez?: number }) {
  const parte = useParte<FonteArtigo & { gratuito: boolean; temResumo?: boolean }>('artigos', texto, vez)
  return (
    <Secao nome="Artigos">
      {parte === null ? (
        <>
          <p className="so-leitor">Buscando artigos…</p>
          <Esqueleto quantos={3} forma="linha" />
        </>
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
              {a.temResumo && <EntenderArtigo url={a.url} semRevisao={a.tipo === 'sem-revisao-por-pares'} />}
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
