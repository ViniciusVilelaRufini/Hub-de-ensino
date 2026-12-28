// A tela de assistir sem vídeo: um relógio simulado conduz os painéis das aulas de exemplo.
import { useState } from 'react'
import { aulaParabola, aulaParada, aulaRevolucao, legendaParabola, legendaParada, legendaRevolucao } from '../../shared/exemplos'
import { NOMES_AREAS, type Aula, type Cena, type Nivel } from '../../shared/tipos'
import { DiagramaView } from '../partes/diagramas/DiagramaView'
import { Explicacao } from '../partes/Explicacao'
import { Mapa } from '../partes/Mapa'
import { cenasDoNivel, cenaVisivel, situacaoEm } from '../sincronia'
import { emMinutos, useRelogio } from './relogio'

const AULAS = [
  { aula: aulaParada, duracao: legendaParada.duracao!, tema: 'Parada cardíaca' },
  { aula: aulaParabola, duracao: legendaParabola.duracao!, tema: 'Parábola' },
  { aula: aulaRevolucao, duracao: legendaRevolucao.duracao!, tema: 'Revolução Industrial' },
]

/** A aula abre pouco antes da primeira cena, para o play mostrar logo a animação. */
const abertura = (aula: Aula) => Math.max(0, (aula.cenas[0]?.inicio ?? 0) - 3)

const rodape = (aula: Aula) =>
  aula.materia === 'saude'
    ? 'Conteúdo educativo. Não substitui orientação médica.'
    : 'Conteúdo educativo, preparado com IA. Confira as fontes.'

function Escolha<T extends string | number>({
  rotulo,
  opcoes,
  valor,
  aoEscolher,
}: {
  rotulo: string
  opcoes: [T, string][]
  valor: T
  aoEscolher: (v: T) => void
}) {
  return (
    <div role="group" aria-label={rotulo} className="escolha">
      {opcoes.map(([v, nome]) => (
        <button key={v} type="button" aria-pressed={v === valor} onClick={() => aoEscolher(v)}>
          {nome}
        </button>
      ))}
    </div>
  )
}

export function Demonstracao() {
  const [indiceDaAula, setIndiceDaAula] = useState(0)
  const { aula, duracao } = AULAS[indiceDaAula]!
  const relogio = useRelogio(duracao, abertura(aula))
  const [nivel, setNivel] = useState<Nivel>('curioso')
  const [fixada, setFixada] = useState<string | null>(null)
  const [outroDe, setOutroDe] = useState<string | null>(null)
  /** Onde o último salto parou: enquanto for a mesma cena, nada é reconstruído. */
  const [salto, setSalto] = useState<{ base: string | null; visivel: string | null } | null>(null)

  const situacao = situacaoEm(aula, relogio.t, nivel)
  const cena = cenaVisivel(aula, relogio.t, nivel, fixada)
  const cenas = cenasDoNivel(aula, nivel)
  const presa = cena !== null && cena.id === fixada
  const pular = salto !== null && salto.base === (situacao.cena?.id ?? null) && salto.visivel === (cena?.id ?? null)
  const movimento = { tocando: relogio.tocando, pular }

  /** Salto de tempo ou troca de nível: os painéis mostram direto o estado final. */
  const saltar = (t: number, n: Nivel = nivel, presaEm: string | null = fixada) =>
    setSalto({ base: situacaoEm(aula, t, n).cena?.id ?? null, visivel: cenaVisivel(aula, t, n, presaEm)?.id ?? null })
  const irPara = (t: number) => {
    relogio.ir(t)
    saltar(t)
  }
  const soltar = () => {
    setFixada(null)
    setOutroDe(null)
    saltar(relogio.t, nivel, null)
  }
  const trocarAula = (i: number) => {
    setIndiceDaAula(i)
    relogio.recomecar(abertura(AULAS[i]!.aula))
    setFixada(null)
    setOutroDe(null)
    setSalto(null)
  }
  const tocar = () => {
    if (relogio.t >= duracao) {
      relogio.ir(abertura(aula))
      setSalto(null)
    }
    relogio.alternar()
  }

  const posicao = situacao.cena ? `Cena ${situacao.indice + 1} de ${cenas.length}: ${situacao.cena.titulo[nivel]}` : 'Aguardando o primeiro assunto.'
  const status = relogio.t >= duracao ? 'A demonstração terminou.' : posicao
  const aviso = presa
    ? `Fixado em ${emMinutos(cena.inicio ?? 0)}. O vídeo continua.`
    : !cena
      ? `O primeiro assunto aparece em ${emMinutos(cenas[0]?.inicio ?? 0)}.`
      : situacao.quieto
        ? 'Nada novo neste trecho. Este foi o último assunto.'
        : null

  return (
    <div className="tela">
      <header className="topo">
        <p className="marca">
          <span aria-hidden="true" />
          Hub de ensino
        </p>
        <h1>{aula.mapa.raiz}</h1>
        <Escolha
          rotulo="Aula de exemplo"
          opcoes={AULAS.map((a, i): [number, string] => [i, `${NOMES_AREAS[a.aula.materia]} · ${a.tema}`])}
          valor={indiceDaAula}
          aoEscolher={trocarAula}
        />
        <Escolha<Nivel>
          rotulo="Nível"
          opcoes={[['curioso', 'Curioso'], ['estudante', 'Estudante']]}
          valor={nivel}
          aoEscolher={(n) => {
            setNivel(n)
            saltar(relogio.t, n)
          }}
        />
      </header>

      <main>
        <div className="coluna-palco">
          <section className="palco" aria-label="Vídeo simulado">
            <TelaDoVideo cena={cena} nivel={nivel} tempo={relogio.t} />
            <div className="controles">
              <div className="linha-controles">
                <button type="button" className="tocar" aria-label={relogio.tocando ? 'Pausar' : 'Tocar'} onClick={tocar}>
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <path d={relogio.tocando ? 'M3 2h4v12H3zM9 2h4v12H9z' : 'M4 2.5v11l9-5.5z'} />
                  </svg>
                </button>
                <div className="barra-de-tempo">
                  <input
                    type="range"
                    min={0}
                    max={duracao}
                    step={1}
                    value={Math.floor(relogio.t)}
                    aria-label="Tempo do vídeo"
                    aria-valuetext={`${emMinutos(relogio.t)} de ${emMinutos(duracao)}`}
                    onChange={(e) => irPara(Number(e.target.value))}
                    style={{ '--progresso': `${(relogio.t / duracao) * 100}%` } as React.CSSProperties}
                  />
                  <div className="marcadores">
                    {cenas.map((c, i) => (
                      <button
                        key={c.id}
                        type="button"
                        className={i < situacao.indice ? 'vista' : i === situacao.indice ? 'agora' : ''}
                        style={{ left: `${((c.inicio ?? 0) / duracao) * 100}%` }}
                        aria-label={`Ir para ${emMinutos(c.inicio ?? 0)}, ${c.titulo[nivel]}`}
                        onClick={() => irPara(c.inicio ?? 0)}
                      >
                        <span>{i + 1}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <span className="tempo">
                  {emMinutos(relogio.t)} / {emMinutos(duracao)}
                </span>
              </div>
              <div className="linha-estado">
                <span aria-live="polite">{status}</span>
                <Escolha<1 | 2>
                  rotulo="Velocidade"
                  opcoes={[[1, '1x'], [2, '2x']]}
                  valor={relogio.velocidade}
                  aoEscolher={relogio.setVelocidade}
                />
              </div>
            </div>
          </section>
          <footer>{rodape(aula)}</footer>
        </div>

        <aside className={`paineis${presa ? ' presos' : ''}`} aria-label="Painéis">
          <div className="paineis-topo">
            <button
              type="button"
              className="fixar"
              aria-pressed={presa}
              disabled={!cena}
              onClick={() => (presa ? soltar() : setFixada(cena!.id))}
            >
              {presa ? 'Soltar' : 'Fixar'}
            </button>
          </div>
          {aviso && <p className={`aviso${presa ? ' aviso-fixado' : ''}`}>{aviso}</p>}
          {cena && (
            <section>
              <h2>O que está acontecendo</h2>
              <Explicacao
                cena={cena}
                nivel={nivel}
                glossario={aula.glossario}
                outroJeito={outroDe === cena.id}
                aoTrocarJeito={() => {
                  setOutroDe(outroDe === cena.id ? null : cena.id)
                  setFixada(cena.id)
                }}
                tamanho="medio"
              />
            </section>
          )}
          {cena?.diagrama[nivel] && (
            <section>
              <h2>Diagrama</h2>
              <DiagramaView diagrama={cena.diagrama[nivel]} movimento={movimento} />
            </section>
          )}
          <section>
            <h2>Mapa mental</h2>
            <Mapa aula={aula} nivel={nivel} cenaAtualId={cena?.id ?? null} ate={relogio.t} movimento={movimento} />
          </section>
        </aside>
      </main>
    </div>
  )
}

/** O lugar do vídeo, com o mesmo formato, dizendo que não há vídeo. */
function TelaDoVideo({ cena, nivel, tempo }: { cena: Cena | null; nivel: Nivel; tempo: number }) {
  return (
    <div className="quadro-do-video">
      <p className="sem-video">Demonstração, sem vídeo</p>
      <p className="relogio-grande">{emMinutos(tempo)}</p>
      <p className="assunto">{cena?.titulo[nivel] ?? 'O assunto aparece aqui'}</p>
    </div>
  )
}
