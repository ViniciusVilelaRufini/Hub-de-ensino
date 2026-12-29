// O que já está no hub sobre a pergunta: primeiro as aulas deste navegador, na hora e sem servidor;
// depois os temas do servidor, sem repetir cena.
import { useMemo, useState } from 'react'
import { videoPronto } from '../../shared/aulaPronta'
import { aulaParabola, aulaParada, aulaRevolucao } from '../../shared/exemplos'
import { radicais } from '../../shared/radicais'
import type { Nivel } from '../../shared/tipos'
import type { ItemDoHub, TemaDoHub } from '../api'
import { idsDaAba } from '../aulasDaAba'
import { buscarNasAulas, curto, type Achado, type AulaPesquisavel } from '../buscaNasAulas'
import { guardados } from '../guardados'
import { registroDoVideo } from '../registroPronto'
import { Secao, useParte } from './Parte'
import { RespostaGuardada } from './RespostaGuardada'

const DE_INICIO = 8

/** As guardadas (as mais recentes antes), as só desta aba, a que vem pronta e as da demonstração. */
function aulasDoNavegador(): AulaPesquisavel[] {
  const ids = new Set([...guardados.listar().map((g) => g.legenda.videoId), ...idsDaAba(), videoPronto.id])
  const minhas = [...ids].flatMap((id): AulaPesquisavel[] => {
    const r = registroDoVideo(id)
    return r ? [{ videoId: id, titulo: r.legenda.titulo, aula: r.aula, temTempos: r.legenda.temTempos, momentos: r.momentos }] : []
  })
  const exemplos = [aulaParada, aulaParabola, aulaRevolucao].map((aula, i) => ({
    videoId: null,
    demonstracao: i,
    titulo: `Demonstração: ${aula.mapa.raiz}`,
    aula,
    temTempos: true,
    momentos: [],
  }))
  return [...minhas, ...exemplos]
}

function nasAulas(q: string): Achado[] {
  const achados = buscarNasAulas(q, aulasDoNavegador())
  // Um exemplo não repete a cena que a pessoa já tem num vídeo.
  const minhas = new Set(achados.filter((a) => a.videoId !== null && a.cena).map((a) => radicais(a.cena!)))
  return achados.filter((a) => a.videoId !== null || !a.cena || !minhas.has(radicais(a.cena)))
}

/** O que casou, quando diz algo, e uma linha que explica a cena. */
function linhas(a: Achado, nivel: Nivel): string[] {
  const explicacao = curto(a.explicacao?.[nivel] ?? '')
  // O termo já vem com o significado; a anotação é da pessoa e vai com a explicação.
  if (a.oQue === 'Termo') return [a.trecho]
  if (a.oQue === 'Anotação') return [a.trecho, explicacao].filter(Boolean)
  if (explicacao) return [explicacao]
  return a.trecho === (a.cena ?? a.video) ? [] : [a.trecho]
}

export function NoSeuHub({ q, vez, nivel }: { q: string; vez: number; nivel: Nivel }) {
  const parte = useParte<ItemDoHub>('hub', q, vez)
  const daqui = useMemo(() => nasAulas(q), [q])
  const [todos, setTodos] = useState(false)

  const cenas = new Set(daqui.filter((a) => a.cena).map((a) => `${a.videoId}|${radicais(a.cena!)}`))
  const daResposta = parte && !('erro' in parte) ? parte.itens.filter((t): t is Extract<ItemDoHub, { tipo: 'resposta' }> => 'tipo' in t) : []
  const temas = parte && !('erro' in parte) ? parte.itens.filter((t): t is TemaDoHub => !('tipo' in t)) : []
  const doServidor = temas.filter((t) => !cenas.has(`${t.videoId}|${radicais(t.titulo)}`) && registroDoVideo(t.videoId) !== null)
  const itens = [
    // O que a pessoa já pagou vem antes.
    ...daResposta.map((r) => <RespostaGuardada key={r.id} salva={r} nivel={nivel} />),
    ...daqui.map((a) => (
      <li key={a.chave}>
        <h3>{a.cena ?? a.video}</h3>
        {/* Quando o título já diz o vídeo ou o trecho, não se repete. */}
        <p className="de-onde">
          {a.cena && (
            <>
              <span>{a.video}</span> ·{' '}
            </>
          )}
          {a.oQue}
        </p>
        {linhas(a, nivel).map((linha) => (
          <p key={linha}>{linha}</p>
        ))}
        <a href={a.href} aria-label={`Abrir: ${a.cena ?? a.video}`}>
          Abrir
        </a>
      </li>
    )),
    ...doServidor.map((item) => (
      <li key={item.id}>
        <h3>{item.titulo}</h3>
        {/* Um tema não tem fonte. */}
        {item.materia === 'saude' && (
          <p className="sem-fonte">Sem fonte que confirme: não trate como fato. Procure um profissional ou um órgão de saúde.</p>
        )}
        <p>{item.texto.curioso || item.texto.estudante}</p>
        {item.termos.map((t) => (
          <p key={t.termo} className="termo-achado">
            <strong>{t.termo}</strong>: {t.significado}
          </p>
        ))}
        <a href={`/assistir/${item.videoId}`}>Ver no vídeo</a>
      </li>
    )),
  ]

  return (
    <Secao nome="No seu hub">
      {itens.length > 0 ? (
        <>
          <ul className="achados-do-hub">{todos ? itens : itens.slice(0, DE_INICIO)}</ul>
          {!todos && itens.length > DE_INICIO && (
            <button type="button" className="botao-leve" onClick={() => setTodos(true)}>
              Ver mais
            </button>
          )}
        </>
      ) : parte === null ? (
        <p>Procurando no seu hub…</p>
      ) : 'erro' in parte ? (
        <p>Não deu para procurar no seu hub.</p>
      ) : (
        <p>Nada no seu hub sobre isso ainda.</p>
      )}
    </Secao>
  )
}
