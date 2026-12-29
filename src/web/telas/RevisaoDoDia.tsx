// A revisão do dia: até 20 cartões vencidos, um de cada vez. Nada aqui chama a IA.
import { useEffect, useRef, useState } from 'react'
import { removerCartaoDeResposta } from '../cartoesDeResposta'
import { hojeLocal, memoria, responder } from '../memoria'
import { Cabecalho } from '../partes/Cabecalho'
import { useMovimentoReduzido } from '../partes/construcao'
import { emMinutos } from '../partes/tempo'
import { cartoesDisponiveis, revisaoDeHoje } from '../revisaoDeHoje'
import { RODAPE_GERAL } from './mensagens'

function porExtenso(dia: string): string {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(a!, m! - 1, d!).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
}

type Saida = 'vira' | 'lembrou' | 'nao-lembrou'

/**
 * O cartão que sai é uma cópia por cima da tela: o próximo já está no lugar e responde às teclas
 * enquanto ela anda. O leitor de tela não a vê, e o navegador sem animações não a cria.
 */
function despedir(cartao: HTMLElement | null, saida: Saida) {
  const lugar = cartao?.closest('.dia-falado')
  if (!cartao || !lugar || !('getAnimations' in cartao)) return
  for (const antiga of lugar.querySelectorAll('.saindo')) antiga.remove()
  const copia = cartao.cloneNode(true) as HTMLElement
  copia.setAttribute('aria-hidden', 'true')
  copia.inert = true
  copia.removeAttribute('tabindex')
  copia.className = `cartao-de-memoria saindo ${saida}`
  Object.assign(copia.style, {
    top: `${cartao.offsetTop}px`,
    left: `${cartao.offsetLeft}px`,
    width: `${cartao.offsetWidth}px`,
    height: `${cartao.offsetHeight}px`,
  })
  copia.addEventListener('animationend', () => copia.remove())
  lugar.append(copia)
}

export function RevisaoDoDia() {
  const [hoje] = useState(() => hojeLocal())
  const [fila] = useState(() => revisaoDeHoje(cartoesDisponiveis(), hoje))
  const [posicao, setPosicao] = useState(0)
  const [virado, setVirado] = useState(false)
  /** Só depois do primeiro virar o cartão se move e recebe o foco. */
  const [mexido, setMexido] = useState(false)
  /** Virado, o cartão gira; respondido, o próximo surge no lugar. */
  const [chegada, setChegada] = useState<'vira' | 'chega'>('vira')
  const reduzido = useMovimentoReduzido()
  const [falhou, setFalhou] = useState(false)
  const [respondidos, setRespondidos] = useState(0)
  const cartaoNaTela = useRef<HTMLDivElement>(null)
  const atual = fila[posicao]

  const sair = (saida: Saida) => {
    setChegada(saida === 'vira' ? 'vira' : 'chega')
    if (!reduzido) despedir(cartaoNaTela.current, saida)
  }
  const virar = () => {
    sair('vira')
    setVirado(!virado)
    setMexido(true)
  }
  const responderAtual = (lembrou: boolean) => {
    if (!atual || !virado) return
    // Outra aba pode ter respondido ou apagado este cartão.
    const agora = memoria.ler(atual.estado.videoId, atual.estado.cartaoId)
    if (agora && agora.venceEm <= hoje) {
      setFalhou(!memoria.salvar(responder(agora, lembrou, hoje)))
      setRespondidos((n) => n + 1)
    }
    sair(lembrou ? 'lembrou' : 'nao-lembrou')
    setVirado(false)
    setMexido(true)
    setPosicao(posicao + 1)
  }

  const tirar = (id: string) => {
    removerCartaoDeResposta(id)
    setChegada('chega')
    setVirado(false)
    setMexido(true)
    setPosicao(posicao + 1)
  }

  useEffect(() => {
    if (mexido) cartaoNaTela.current?.focus()
  }, [virado, posicao, mexido])

  const teclas = useRef((_: KeyboardEvent) => {})
  teclas.current = (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !atual) return
    // Na lista do tema, as teclas são dela.
    if (e.target instanceof Element && e.target.closest('select')) return
    if (e.key === '1') responderAtual(true)
    else if (e.key === '2') responderAtual(false)
    else if (e.code === 'Space') {
      // Num botão ou link, o espaço já é deles.
      if (e.target instanceof Element && e.target.closest('button, a, input, textarea, summary')) return
      e.preventDefault()
      virar()
    }
  }
  useEffect(() => {
    const ouvir = (e: KeyboardEvent) => teclas.current(e)
    window.addEventListener('keydown', ouvir)
    return () => window.removeEventListener('keydown', ouvir)
  }, [])

  const proxima = atual
    ? null
    : (cartoesDisponiveis()
        .map((c) => c.estado.venceEm)
        .filter((dia) => dia > hoje)
        .sort()[0] ?? null)

  return (
    <div className="tela entrada dia">
      <Cabecalho atual="/hoje" />
      <main>
        <h1 className="surge">
          Revisão <em>do dia</em>
        </h1>
        {falhou && (
          <p className="erro-do-campo" role="alert">
            Não deu para guardar a resposta neste navegador.
          </p>
        )}
        {/* A região falada fica sempre no lugar; o que muda é o que está dentro. */}
        <div className="dia-falado" aria-live="polite">
        {atual ? (
          <>
            <p className="dia-conta">
              Cartão {posicao + 1} de {fila.length}
            </p>
            <div
              key={`${posicao}-${virado}`}
              ref={cartaoNaTela}
              tabIndex={-1}
              className={`cartao-de-memoria${!mexido ? '' : chegada === 'vira' ? ' vira' : ' chega'}`}
            >
              <p className="dia-origem">{atual.titulo}</p>
              <p className="dia-frente">{atual.cartao.frente}</p>
              {virado && <p className="dia-verso">{atual.cartao.verso}</p>}
            </div>
            <div className="dia-acoes">
              {virado ? (
                <>
                  <button type="button" className="principal" onClick={() => responderAtual(true)}>
                    Lembrei <kbd>1</kbd>
                  </button>
                  <button type="button" className="secundario" onClick={() => responderAtual(false)}>
                    Não lembrei <kbd>2</kbd>
                  </button>
                  {!atual.daResposta ? (
                    <a className="botao-leve" href={`/assistir/${atual.estado.videoId}${atual.inicio === null ? '' : `?t=${Math.floor(atual.inicio)}`}`}>
                      {atual.inicio === null ? 'Ver a cena no vídeo' : `Ver a cena em ${emMinutos(atual.inicio)}`}
                    </a>
                  ) : (
                    atual.daResposta.videoId && (
                      <a className="botao-leve" href={`/assistir/${atual.daResposta.videoId}`}>
                        Ver o vídeo
                      </a>
                    )
                  )}
                </>
              ) : (
                <button type="button" className="principal" onClick={virar}>
                  Virar o cartão <kbd>Espaço</kbd>
                </button>
              )}
              {atual.daResposta && (
                <button type="button" className="botao-leve" onClick={() => tirar(atual.daResposta!.id)}>
                  Tirar da revisão
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="dia-fim">
            <p className="dia-frente">
              {respondidos > 0
                ? `Você revisou ${respondidos} ${respondidos === 1 ? 'cartão' : 'cartões'}.`
                : proxima || fila.length > 0
                  ? 'Nada para revisar hoje.'
                  : 'Ainda não há cartões para revisar.'}
            </p>
            {proxima ? (
              <p>A próxima revisão é em {porExtenso(proxima)}.</p>
            ) : (
              fila.length === 0 && <p>Os cartões aparecem quando você chega ao fim de um vídeo ou abre a revisão dele.</p>
            )}
            <a className="principal" href="/">
              Ir para o início
            </a>
          </div>
        )}
        </div>
        <footer>
          <p>{RODAPE_GERAL}</p>
        </footer>
      </main>
    </div>
  )
}
