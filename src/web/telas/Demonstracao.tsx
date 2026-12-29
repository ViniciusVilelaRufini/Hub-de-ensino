// A tela de assistir sem vídeo: um relógio simulado conduz os painéis das aulas de exemplo.
import { SeletorDeTema } from '../partes/SeletorDeTema'
import { useState } from 'react'
import { videoPronto } from '../../shared/aulaPronta'
import { aulaParabola, aulaParada, aulaRevolucao, legendaParabola, legendaParada, legendaRevolucao } from '../../shared/exemplos'
import { type Aula, type Cena, type Nivel } from '../../shared/tipos'
import { Assunto } from '../partes/Assunto'
import { Controles } from '../partes/Controles'
import { Escolha } from '../partes/Escolha'
import { Paineis } from '../partes/Paineis'
import { rodape } from '../partes/rodape'
import { emMinutos } from '../partes/tempo'
import { usePaineis } from '../partes/usePaineis'
import { useRelogio } from './relogio'

const AULAS = [
  { aula: aulaParada, duracao: legendaParada.duracao! },
  { aula: aulaParabola, duracao: legendaParabola.duracao! },
  { aula: aulaRevolucao, duracao: legendaRevolucao.duracao! },
]

/** A aula abre pouco antes da primeira cena, para o play mostrar logo a animação. */
const abertura = (aula: Aula) => Math.max(0, (aula.cenas[0]?.inicio ?? 0) - 3)

/** A pesquisa no hub abre numa aula e num momento: `?aula=2&t=120`. */
function pedido() {
  const busca = new URLSearchParams(window.location.search)
  const indice = Number(busca.get('aula'))
  const t = Number(busca.get('t') ?? NaN)
  const valido = Number.isInteger(indice) && indice >= 0 && indice < AULAS.length
  return { indice: valido ? indice : 0, t: valido && Number.isFinite(t) && t >= 0 ? Math.min(t, AULAS[indice]!.duracao) : null }
}

export function Demonstracao() {
  const [vindo] = useState(pedido)
  const [indiceDaAula, setIndiceDaAula] = useState(vindo.indice)
  const { aula, duracao } = AULAS[indiceDaAula]!
  const relogio = useRelogio(duracao, vindo.t ?? abertura(aula))
  const [nivel, setNivel] = useState<Nivel>('curioso')
  const paineis = usePaineis(aula, relogio.t, nivel, relogio.tocando)
  const { situacao, cena, cenas } = paineis
  const irPara = (t: number) => {
    relogio.ir(t)
    paineis.saltar(t)
  }
  const trocarAula = (i: number) => {
    setIndiceDaAula(i)
    relogio.recomecar(abertura(AULAS[i]!.aula))
    paineis.limpar()
  }
  const tocar = () => {
    if (relogio.t >= duracao) {
      relogio.ir(abertura(aula))
      paineis.limpar()
    }
    relogio.alternar()
  }

  const posicao = situacao.cena ? `Cena ${situacao.indice + 1} de ${cenas.length}: ${situacao.cena.titulo[nivel]}` : 'Aguardando o primeiro assunto.'
  const status = relogio.t >= duracao ? 'A demonstração terminou.' : posicao

  return (
    <div className="tela">
      <header className="topo">
        <div className="marca-e-tema">
          <a className="marca" href="/">
            <span aria-hidden="true" />
            Hub de ensino
          </a>
          <SeletorDeTema />
        </div>
        <h1>{aula.mapa.raiz}</h1>
        <Assunto area={aula.materia} />
        <Escolha<Nivel>
          rotulo="Nível"
          opcoes={[['curioso', 'Curioso'], ['estudante', 'Estudante']]}
          valor={nivel}
          aoEscolher={(n) => {
            setNivel(n)
            paineis.saltar(relogio.t, n)
          }}
        />
      </header>

      <main>
        <div className="coluna-palco">
          <section className="palco" aria-label="Vídeo simulado">
            <TelaDoVideo
              cena={cena}
              nivel={nivel}
              tempo={relogio.t}
              aoVerOutro={() => trocarAula((indiceDaAula + 1) % AULAS.length)}
            />
            <Controles
              tocando={relogio.tocando}
              t={relogio.t}
              duracao={duracao}
              cenas={cenas}
              nivel={nivel}
              indice={situacao.indice}
              aoTocar={tocar}
              aoIr={irPara}
            >
              <span aria-live="polite">{status}</span>
              <Escolha<1 | 2>
                rotulo="Velocidade"
                opcoes={[[1, '1x'], [2, '2x']]}
                valor={relogio.velocidade}
                aoEscolher={relogio.setVelocidade}
              />
            </Controles>
          </section>
          <p className="convite">
            <a href={`/assistir/${videoPronto.id}`}>Assistir com vídeo de verdade</a>
            <span>
              {videoPronto.titulo}, do canal {videoPronto.canal}
            </span>
          </p>
          <footer>{rodape(aula)}</footer>
        </div>

        <Paineis paineis={paineis} aula={aula} nivel={nivel} t={relogio.t} />
      </main>
    </div>
  )
}

/** O lugar do vídeo, com o mesmo formato, dizendo que não há vídeo. */
function TelaDoVideo({ cena, nivel, tempo, aoVerOutro }: { cena: Cena | null; nivel: Nivel; tempo: number; aoVerOutro: () => void }) {
  return (
    <div className="quadro-do-video">
      <div className="aviso-de-exemplo">
        <p className="sem-video">Demonstração, sem vídeo</p>
        <button type="button" className="outro-exemplo" onClick={aoVerOutro}>
          Ver outro exemplo
        </button>
      </div>
      <p className="relogio-grande">{emMinutos(tempo)}</p>
      <p className="assunto">{cena?.titulo[nivel] ?? 'O assunto aparece aqui'}</p>
    </div>
  )
}
