// Praticar: exercícios curtos com o material da aula, um por vez, com resposta na hora. Sem IA.
import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { useMovimentoReduzido } from '../construcao'
import { Agrupar } from './Agrupar'
import { Ligar } from './Ligar'
import { Ordenar } from './Ordenar'
import type { Conferido, Veredito } from './mexer'
import type { Exercicio } from './montar'

const titulo = (e: Exercicio) =>
  e.tipo === 'agrupar' ? 'Separe em grupos' : e.tipo === 'ligar' ? 'Ligue a palavra ao significado' : e.ciclo ? 'Ponha o ciclo em ordem' : e.quando ? 'Ponha em ordem' : 'Ponha na ordem da aula'
const dica = (e: Exercicio) =>
  e.tipo === 'agrupar' ? (
    'Arraste cada peça, ou toque nela e depois no grupo.'
  ) : e.tipo === 'ligar' ? (
    'Puxe um traço de um lado ao outro, ou toque nos dois.'
  ) : (
    <>
      Arraste cada peça<span className="so-no-toque"> pelos três riscos</span>, ou toque nela e depois no lugar.
      {e.ciclo && ' Pode começar por qualquer etapa.'}
    </>
  )

/** Quem clica duas vezes em Conferir ainda não viu a resposta. */
const RESPIRO_MS = 400

/** O traço de progresso: a parte feita é riscada por cima da pontilhada. */
function Progresso({ feitos, total, nome }: { feitos: number; total: number; nome: string }) {
  const onda = 'M2 7C30 2 52 11 84 6S140 3 172 7 232 11 262 6 330 3 398 7'
  return (
    <div className="progresso-do-treino" role="progressbar" aria-label={nome} aria-valuemin={0} aria-valuemax={total} aria-valuenow={feitos}>
      <svg viewBox="0 0 400 14" preserveAspectRatio="none" aria-hidden="true">
        <path className="progresso-trilho" d={onda} />
        <path className="progresso-feito" pathLength={1} style={{ strokeDashoffset: 1 - feitos / total }} d={onda} />
      </svg>
    </div>
  )
}

/** Riscos em volta do resultado. Qualquer tecla ou toque mostra logo o desenho pronto. */
function Fim({ acertos, total, depois, children }: { acertos: number; total: number; depois: number; children?: ReactNode }) {
  const reduzido = useMovimentoReduzido()
  const [andando, setAndando] = useState(!reduzido)
  const texto = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    texto.current?.focus()
    const parar = () => setAndando(false)
    window.addEventListener('keydown', parar)
    window.addEventListener('pointerdown', parar)
    return () => {
      window.removeEventListener('keydown', parar)
      window.removeEventListener('pointerdown', parar)
    }
  }, [])
  return (
    <div className={`festa${andando ? ' andando' : ''}`}>
      <div>
        <h2 ref={texto} tabIndex={-1}>
          Você acertou {acertos} de {total}
        </h2>
        <svg viewBox="0 0 420 200" aria-hidden="true">
          <path pathLength={1} d="M70 118C52 62 130 34 218 34s150 26 144 70-82 62-160 60S72 146 84 96" />
          {acertos > 0 &&
            // Os riscos saem do meio para fora, um depois do outro.
            Array.from({ length: 12 }, (_, i) => {
              const a = (i / 12) * 2 * Math.PI + 0.12
              const [c, s] = [Math.cos(a), Math.sin(a)]
              const longe = i % 2 ? 1.2 : 1.32
              return (
                <path
                  key={i}
                  className={i % 2 ? 'risco-azul' : 'risco-laranja'}
                  pathLength={1}
                  style={{ animationDelay: `${450 + i * 45}ms` }}
                  d={`M${212 + 172 * c} ${100 + 82 * s}L${212 + 172 * longe * c} ${100 + 82 * longe * s}`}
                />
              )
            })}
        </svg>
      </div>
      {depois > 0 && (
        <p>
          E mais {depois} na segunda vez.
        </p>
      )}
      <div className="acoes-do-fim">{children}</div>
    </div>
  )
}

type Props = {
  exercicios: Exercicio[]
  /** A cada "Conferir", também na segunda vez do mesmo exercício. */
  aoResponder: (id: string, acertou: boolean) => void
  aoVerCena: (cenaId: string) => void
  /** O que oferecer no fim. */
  children?: ReactNode
}

export function Praticar({ exercicios, aoResponder, aoVerCena, children }: Props) {
  const total = exercicios.length
  const [fila, setFila] = useState(() => exercicios.map((exercicio) => ({ exercicio, denovo: false })))
  const [vez, setVez] = useState(0)
  const [veredito, setVeredito] = useState<Veredito>(null)
  const [conferido, setConferido] = useState<Conferido>(null)
  const [acertos, setAcertos] = useState({ primeira: 0, segunda: 0 })
  const cabeca = useRef<HTMLHeadingElement>(null)
  // Os dois níveis podem estar na página, um deles escondido.
  const idDoTitulo = useId()
  const respirando = useRef(false)
  useEffect(() => {
    cabeca.current?.focus({ preventScroll: true })
    // Depois de um exercício comprido, o seguinte começa do alto.
    cabeca.current?.closest('.praticar')?.scrollIntoView?.()
  }, [vez])

  const atual = fila[vez]
  if (!atual)
    return (
      <Fim acertos={acertos.primeira} total={total} depois={acertos.segunda}>
        {children}
      </Fim>
    )
  const { exercicio, denovo } = atual

  const conferir = () => {
    if (!veredito || conferido) return
    const { certo } = veredito
    setConferido(certo ? 'certo' : 'errado')
    respirando.current = true
    setTimeout(() => (respirando.current = false), RESPIRO_MS)
    aoResponder(exercicio.id, certo)
    if (certo) setAcertos((a) => (denovo ? { ...a, segunda: a.segunda + 1 } : { ...a, primeira: a.primeira + 1 }))
    // Quem errou vê de novo no fim, uma vez.
    else if (!denovo) setFila([...fila, { exercicio, denovo: true }])
  }
  const continuar = (e: MouseEvent) => {
    if (e.detail > 1 || respirando.current) return
    setVez(vez + 1)
    setConferido(null)
    setVeredito(null)
  }

  // Um exercício está feito quando deu certo ou quando a segunda vez passou.
  const errosNaFila = fila.length - total
  const errosVistos = Math.max(0, vez - total) + (denovo && conferido ? 1 : 0)
  const feitos = (denovo ? total : vez + (conferido ? 1 : 0)) - errosNaFila + errosVistos
  const conta = denovo ? `De novo: ${vez - total + 1} de ${errosNaFila}` : `Exercício ${vez + 1} de ${total}`
  const comum = { conferido, aoMudar: setVeredito }

  return (
    <section className="praticar" aria-labelledby={idDoTitulo}>
      <div className="praticar-topo">
        <p>{conta}</p>
        <Progresso feitos={feitos} total={total} nome="Exercícios feitos" />
      </div>
      <div className="exercicio" key={vez}>
        <header>
          <h2 id={idDoTitulo} ref={cabeca} tabIndex={-1}>
            {titulo(exercicio)}
          </h2>
          <p className="exercicio-assunto">{exercicio.assunto}</p>
          <p className="exercicio-dica">{dica(exercicio)}</p>
          <p className="exercicio-dica dica-do-teclado">No teclado: Enter pega e solta, as setas movem, Esc cancela.</p>
        </header>
        {exercicio.tipo === 'ordenar' ? (
          <Ordenar exercicio={exercicio} {...comum} />
        ) : exercicio.tipo === 'agrupar' ? (
          <Agrupar exercicio={exercicio} {...comum} />
        ) : (
          <Ligar exercicio={exercicio} {...comum} />
        )}
      </div>
      <div className={`retorno${conferido ? ` retorno-${conferido}` : ''}`}>
        <div role="status">
          {conferido === 'certo' && (
            <p className="retorno-frase">
              <svg viewBox="0 0 32 28" aria-hidden="true">
                <path pathLength={1} d="M4 15C8 18 10 21 12 25 16 15 21 8 29 3" />
              </svg>
              Isso mesmo
            </p>
          )}
          {conferido === 'errado' && (
            <>
              <p className="retorno-frase">
                <svg viewBox="0 0 32 28" aria-hidden="true">
                  <path pathLength={1} d="M5 5C12 11 19 17 27 24M26 4C19 11 12 17 6 25" />
                </svg>
                Ainda não
              </p>
              <p aria-hidden="true">O certo ficou aí em cima.{denovo ? '' : ' Você tenta de novo no fim.'}</p>
              <p className="so-leitor">{veredito?.resposta}</p>
            </>
          )}
        </div>
        <div>
          {conferido === 'errado' && (
            <button type="button" className="botao-leve" onClick={() => aoVerCena(veredito!.cenaId)}>
              Ver na aula
            </button>
          )}
          {/* O mesmo botão nas duas horas: o foco não se perde, e Enter segue adiante. */}
          <button type="button" className="principal" disabled={!veredito} onClick={conferido ? continuar : conferir} onKeyDown={(e) => e.repeat && e.preventDefault()}>
            {conferido ? 'Continuar' : 'Conferir'}
          </button>
        </div>
      </div>
    </section>
  )
}
