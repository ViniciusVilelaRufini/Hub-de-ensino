// A revisão: o resumo, o mapa inteiro, as cenas, os momentos salvos e as perguntas. Nada aqui chama a IA.
import { useEffect, useState } from 'react'
import { videoPronto } from '../../shared/aulaPronta'
import type { Aula, Cena, Nivel } from '../../shared/tipos'
import type { Guardado, Momento } from '../guardados'
import { hojeLocal, memoria } from '../memoria'
import { Assunto } from '../partes/Assunto'
import { Cabecalho } from '../partes/Cabecalho'
import { DiagramaView } from '../partes/diagramas/DiagramaView'
import { Escolha } from '../partes/Escolha'
import { PraticarNaRevisao, usePratica } from '../partes/exercicios/PraticarNaRevisao'
import { Explicacao } from '../partes/Explicacao'
import { Fontes } from '../partes/Fontes'
import { Mapa } from '../partes/Mapa'
import { Marca } from '../partes/Marca'
import { useNaTela } from '../partes/naTela'
import { rodape } from '../partes/rodape'
import { emMinutos } from '../partes/tempo'
import { registroDoVideo } from '../registroPronto'
import { urlDoVideo } from '../preparo'
import { capa } from '../partes/CartaoDeVideo'
import { navegar } from '../rota'
import { cenasDoNivel } from '../sincronia'
import { Momentos } from './Momentos'
import { AVISO_DE_REMOVIDO, useGravacao } from './useGravacao'


export function Revisao({ videoId }: { videoId: string }) {
  const [registro] = useState(() => registroDoVideo(videoId))
  useEffect(() => {
    if (!registro) navegar(`/?erro=sem-aula&link=${encodeURIComponent(urlDoVideo(videoId))}`, { substituir: true })
  }, [registro, videoId])
  return registro && <Conteudo registro={registro} />
}

function CenaRevista({ cena, aula, nivel, videoId }: { cena: Cena; aula: Aula; nivel: Nivel; videoId: string }) {
  const [outroJeito, setOutroJeito] = useState(false)
  // Sem vídeo tocando: o desenho começa quando entra na vista (e já vem pronto com movimento reduzido).
  const { ref, visto } = useNaTela()
  return (
    <article id={`cena-${cena.id}`} tabIndex={-1} aria-label={cena.titulo[nivel]}>
      {cena.inicio !== null && (
        <a
          className="ir-para-a-cena"
          href={`/assistir/${videoId}?t=${Math.floor(cena.inicio)}`}
          aria-label={`Voltar ao vídeo em ${emMinutos(cena.inicio)}`}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 1.5v13l11-6.5z" />
          </svg>
          {emMinutos(cena.inicio)}
        </a>
      )}
      <div className="cena-texto">
        <Explicacao
          cena={cena}
          nivel={nivel}
          glossario={aula.glossario}
          outroJeito={outroJeito}
          aoTrocarJeito={() => setOutroJeito(!outroJeito)}
          tamanho="medio"
          fontes={aula.fontes} saude={aula.materia === 'saude'}
        />
      </div>
      {cena.diagrama[nivel] && (
        <div className="cena-desenho" ref={ref}>
          <DiagramaView diagrama={cena.diagrama[nivel]} movimento={{ tocando: visto, pular: false }} />
        </div>
      )}
    </article>
  )
}

/** Quanto as marcas levam para se desenhar, com folga. */
const DESENHO_MS = 1000

function Perguntas({
  perguntas,
  respostas,
  aoResponder,
  aoRefazer,
}: {
  perguntas: Aula['perguntas']
  respostas: Record<number, number>
  aoResponder: (pergunta: number, opcao: number) => void
  aoRefazer: () => void
}) {
  /** Só a pergunta recém-respondida se desenha; as guardadas de antes já vêm prontas. */
  const [agora, setAgora] = useState<number | null>(null)
  useEffect(() => {
    if (agora === null) return
    // Terminado o traço, esconder e mostrar a revisão (como em Praticar) não o repete.
    const fim = setTimeout(() => setAgora(null), DESENHO_MS)
    return () => clearTimeout(fim)
  }, [agora, respostas])
  return (
    <section className="perguntas" aria-labelledby="titulo-das-perguntas">
      <h2 id="titulo-das-perguntas">
        Perguntas <em>de revisão</em>
      </h2>
      {perguntas.map((q, i) => {
        const escolhida = respostas[i]
        const respondida = escolhida !== undefined
        return (
          <article key={i} className={agora === i ? 'agora' : undefined}>
            <h3>
              {i + 1}. {q.texto}
            </h3>
            <div>
              {q.opcoes.map((opcao, k) => {
                const certa = respondida && k === q.certa
                const errou = respondida && k === escolhida && !certa
                return (
                  <button
                    key={k}
                    type="button"
                    className={certa ? 'certa' : errou ? 'errada' : undefined}
                    aria-pressed={escolhida === k}
                    onClick={() => {
                      if (k !== escolhida) setAgora(i)
                      aoResponder(i, k)
                    }}
                  >
                    <span>{opcao}</span>
                    {certa && (
                      <span className="marca-da-opcao">
                        <Marca tipo="certo" />
                        Certa
                      </span>
                    )}
                    {errou && (
                      <span className="marca-da-opcao">
                        <Marca tipo="traco" />
                        <span>
                          Sua resposta<span className="so-leitor">, errada</span>
                        </span>
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
            <div aria-live="polite">
              {respondida && (
                <>
                  <p className="so-leitor">{escolhida === q.certa ? 'Certa.' : `Errada. A certa é: ${q.opcoes[q.certa]}`}</p>
                  <p className="explicacao-da-resposta">{q.explicacao}</p>
                </>
              )}
            </div>
          </article>
        )
      })}
      {Object.keys(respostas).length > 0 && (
        <button type="button" className="botao-leve" onClick={aoRefazer}>
          Refazer as perguntas
        </button>
      )}
    </section>
  )
}

function Conteudo({ registro }: { registro: Guardado }) {
  const { aula, legenda } = registro
  const id = legenda.videoId
  const [nivel, setNivel] = useState<Nivel>(registro.nivel)
  const [respostas, setRespostas] = useState(registro.respostas)
  const [momentos, setMomentos] = useState<Momento[]>(registro.momentos)
  const { falhou: falhouAoGravar, removido, foiApagado } = useGravacao(registro, { nivel, respostas, momentos })
  const mapa = useNaTela()
  const [semCartoes, setSemCartoes] = useState(false)
  // Abrir a revisão põe os cartões do vídeo na memória.
  useEffect(() => {
    if (!foiApagado()) setSemCartoes(!memoria.incluir(id, aula, nivel, hojeLocal()))
  }, [id, aula, nivel, foiApagado])
  const cenas = cenasDoNivel(aula, nivel)
  const pratica = usePratica(aula, nivel)
  // As duas últimas palavras em destaque, como no design.
  const palavras = legenda.titulo.split(' ')
  const corte = Math.max(1, palavras.length - 2)

  return (
    <div className="tela entrada revisao">
      <Cabecalho>
        <a className="link-do-topo" href={`/assistir/${id}`}>
          Voltar ao vídeo
        </a>
        {pratica.aberta ? (
          <button type="button" className="botao-leve" onClick={pratica.sair}>
            Voltar à revisão
          </button>
        ) : (
          <Escolha<Nivel>
            rotulo="Nível"
            opcoes={[['curioso', 'Curioso'], ['estudante', 'Estudante']]}
            valor={nivel}
            aoEscolher={setNivel}
          />
        )}
      </Cabecalho>
      <PraticarNaRevisao pratica={pratica} />
      <main hidden={pratica.aberta}>
        {removido && (
          <p className="erro-do-campo" role="alert">
            {AVISO_DE_REMOVIDO}
          </p>
        )}
        {!removido && (falhouAoGravar || semCartoes) && (
          <p className="erro-do-campo" role="alert">
            Não deu para guardar neste navegador. As respostas, os momentos e os cartões podem se perder ao sair.
          </p>
        )}
        <section className="revisao-abertura">
          <div>
            <img className="capa-da-revisao" data-voo={id} src={capa(id)} alt="" />
            <h1 className="surge">
              {palavras.slice(0, corte).join(' ')}
              {palavras.length > corte && (
                <>
                  {' '}
                  <em>{palavras.slice(corte).join(' ')}</em>
                </>
              )}
            </h1>
            <Assunto area={aula.materia} />
            <p className="surge">{aula.resumo[nivel]}</p>
            <Fontes fontes={aula.fontes} />
            <div className="acoes-da-abertura">
              <a className="principal" href={`/assistir/${id}?t=0`}>
                Assistir de novo
              </a>
              {pratica.temMaterial && (
                <button type="button" className="secundario" id="botao-praticar" onClick={pratica.abrir}>
                  {pratica.exercicios ? 'Continuar praticando' : 'Praticar'}
                </button>
              )}
              {id !== videoPronto.id && (
                <a className="secundario" href={`/preparar/${id}?refazer=1`}>
                  Refazer a aula
                </a>
              )}
            </div>
          </div>
          <section className="cartao-do-mapa" aria-labelledby="titulo-do-mapa" ref={mapa.ref}>
            <h2 id="titulo-do-mapa">Mapa mental completo</h2>
            <Mapa aula={aula} nivel={nivel} cenaAtualId={null} ate={null} movimento={{ tocando: mapa.visto, pular: false }} />
          </section>
        </section>

        {cenas.length > 0 && (
          <section className="cena-por-cena" aria-labelledby="titulo-das-cenas">
            <h2 id="titulo-das-cenas">
              Cena <em>por cena</em>
            </h2>
            <div>
              {cenas.map((cena) => (
                <CenaRevista key={cena.id} cena={cena} aula={aula} nivel={nivel} videoId={id} />
              ))}
            </div>
          </section>
        )}

        {momentos.length > 0 && (
          <div className="momentos-da-revisao">
            <h2>
              Momentos <em>salvos</em>
            </h2>
            <Momentos
              momentos={momentos}
              aula={aula}
              nivel={nivel}
              novoId={null}
              aoIr={(t) => navegar(`/assistir/${id}?t=${Math.floor(t)}`)}
              aoAnotar={(alvo, nota) => setMomentos((ms) => ms.map((m) => (m.id === alvo ? { ...m, nota } : m)))}
              aoApagar={(alvo) => setMomentos((ms) => ms.filter((m) => m.id !== alvo))}
            />
          </div>
        )}

        {aula.perguntas.length > 0 &&
          (nivel === 'estudante' ? (
            <Perguntas
              perguntas={aula.perguntas}
              respostas={respostas}
              aoResponder={(i, k) => setRespostas((r) => ({ ...r, [i]: k }))}
              aoRefazer={() => setRespostas({})}
            />
          ) : (
            <p className="convite-as-perguntas">
              As perguntas de revisão aparecem no nível Estudante.{' '}
              <button type="button" className="botao-leve" onClick={() => setNivel('estudante')}>
                Ver como Estudante
              </button>
            </p>
          ))}

        <footer>
          {id === videoPronto.id && (
            <p>
              Vídeo: {videoPronto.titulo}, do canal {videoPronto.canal}.
            </p>
          )}
          <p>{rodape(aula)}</p>
        </footer>
      </main>
    </div>
  )
}
