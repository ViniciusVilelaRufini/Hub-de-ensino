// "Entender este artigo": um clique, um pedido pago. A IA lê só o resumo.
import { PlanoChatGPT } from './PlanoChatGPT'
import { useEffect, useRef, useState } from 'react'
import { cancelarPedido, entenderArtigo, type FimDoArtigo } from '../api'
import { SEM_SERVIDOR } from '../telas/mensagens'
import { Custo, FALHAS } from './Resposta'
import { rodape } from './rodape'

export const AVISO_DO_ARTIGO = 'Entender este artigo usa a sua conta de IA e é cobrado nela. A IA lê só o resumo.'

type Fase = 'nada' | 'enviando' | FimDoArtigo | 'servidor'

export function EntenderArtigo({ url, semRevisao }: { url: string; semRevisao: boolean }) {
  const [fase, setFase] = useState<Fase>('nada')
  const emCurso = useRef<AbortController | null>(null)
  useEffect(() => () => emCurso.current?.abort(), [])

  const pedir = () => {
    // Dois cliques, um pedido: o segundo seria cobrado.
    if (emCurso.current) return
    const pedido = new AbortController()
    emCurso.current = pedido
    setFase('enviando')
    const chegou = (nova: Fase) => {
      if (pedido.signal.aborted) return
      emCurso.current = null
      setFase(nova)
    }
    entenderArtigo(url, pedido.signal).then(chegou, () => chegou('servidor'))
  }
  const cancelar = () => {
    if (emCurso.current) cancelarPedido('artigo', { url })
    emCurso.current?.abort()
    emCurso.current = null
    setFase('nada')
  }

  const fim = typeof fase === 'object' ? fase : null
  return (
    <div className="entender-artigo" aria-live="polite">
      {fase === 'enviando' ? (
        <>
          <p role="status">Lendo o resumo…</p>
          <button type="button" className="botao-leve" onClick={cancelar}>
            Cancelar
          </button>
        </>
      ) : (
        !fim?.ok && (
          <>
            <button type="button" className="botao-leve" onClick={pedir}>
              Entender este artigo
            </button>
            <p className="aviso-da-cobranca">{AVISO_DO_ARTIGO}</p>
          </>
        )
      )}
      {!fim?.ok && <PlanoChatGPT limite={fim?.ok === false && fim.erro === 'limite'} />}
      {fase === 'servidor' && <p role="alert">{SEM_SERVIDOR}</p>}
      {fim && !fim.ok && (
        <>
          <p role="alert">
            {fim.erro === 'artigo-desconhecido' ? 'Pesquise de novo para entender este artigo.' : FALHAS[fim.erro]}
            {(fim.erro === 'sem-conexao' || fim.erro === 'sem-acesso') && (
              <>
                {' '}
                <a href={`/conectar?voltar=${encodeURIComponent(window.location.pathname + window.location.search)}`}>Conectar IA</a>
              </>
            )}
          </p>
          <Custo valor={fim.custo} />
        </>
      )}
      {fim?.ok && (
        <article className="artigo-explicado">
          <h3>{fim.valor.titulo}</h3>
          <h4>O que foi estudado</h4>
          <p>{fim.valor.estudado}</p>
          <h4>O que encontrou</h4>
          <p>{fim.valor.encontrado}</p>
          <h4>Limitações declaradas no resumo</h4>
          <p>{fim.valor.limitacoes || 'O resumo não declara limitações.'}</p>
          <p className="sem-fonte">
            {semRevisao && 'Este texto ainda não passou por revisão de outros pesquisadores. '}
            Feito só com o resumo do artigo. Um estudo isolado não é consenso.
          </p>
          <Custo valor={fim.custo} />
          <p className="rodape-da-resposta">{rodape(fim.valor)}</p>
        </article>
      )}
    </div>
  )
}
