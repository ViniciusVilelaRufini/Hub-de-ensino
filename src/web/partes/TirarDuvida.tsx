// "Tirar dúvida" ao lado da aula: primeiro a própria aula, de graça; depois o hub e a IA.
import { useAvisos } from '../avisos'
import { avisoInteiro, pedeMetodo } from '../../shared/emergencia'
import { useState, type FormEvent } from 'react'
import { parecidas } from '../../shared/parecidas'
import type { Aula, Legenda, Nivel, RespostaSalva } from '../../shared/tipos'
import { lerRespostas } from '../api'
import { pedidoSobreOVideo } from '../../shared/pedidoSobreOVideo'
import { buscarNasAulas, type Achado } from '../buscaNasAulas'
import { OutroJeitoDaCena, ResumoDoVideo, RespostaDaAula } from './RespostaDaAula'
import { LinhaDeAjuda } from './LinhaDeAjuda'
import { RespostaGuardada } from './RespostaGuardada'
import { Andamento, AvisoDeEmergencia, usePergunta } from './Resposta'

export type VideoDaDuvida = {
  /** Pausa e diz se estava tocando. */
  pausar(): boolean
  retomar(): void
  irPara(t: number): void
}

export function TirarDuvida({
  videoId,
  legenda,
  t,
  aula,
  temTempos,
  cenaId,
  nivel,
  video,
}: {
  videoId: string
  legenda: Legenda
  /** Onde o vídeo está, em segundos. */
  t: number | null
  aula: Aula
  temTempos: boolean
  cenaId: string | null
  nivel: Nivel
  video: VideoDaDuvida
}) {
  const avisos = useAvisos()
  const [texto, setTexto] = useState('')
  const [enviada, setEnviada] = useState('')
  const [naAula, setNaAula] = useState<Achado[]>([])
  const [sobreOVideo, setSobreOVideo] = useState<'resumo' | 'parte' | null>(null)
  const [pausado, setPausado] = useState(false)
  const [vazia, setVazia] = useState(false)
  const agora = { videoId, cenaId, nivel, t: t === null ? null : Math.round(t), video: { legenda, aula } }
  const pergunta = usePergunta(agora)
  /** Onde o vídeo estava na última pergunta: a resposta grátis não muda enquanto ele segue. */
  const [doEnvio, setDoEnvio] = useState<typeof agora>(agora)
  const cena = aula.cenas.find((c) => c.id === doEnvio.cenaId)
  /** As respostas já pagas, lidas quando a pessoa vai escrever. */
  const [salvas, setSalvas] = useState<RespostaSalva[]>([])
  const lerSalvas = () => void lerRespostas().then(setSalvas, () => {})
  /** As parecidas com a pergunta nova, mostradas antes de pagar. */
  const [oferta, setOferta] = useState<{ pergunta: string; momento: typeof agora; achadas: RespostaSalva[] } | null>(null)
  const pagar = (q: string, momento: typeof agora) => {
    const achadas = avisoInteiro(q) ? [] : parecidas(salvas, q, videoId)
    if (achadas.length) setOferta({ pergunta: q, momento, achadas })
    else pergunta.enviar(q, false, momento)
  }
  const perguntarAIA = () => pagar(enviada, doEnvio)

  /** Nada da IA nem das guardadas na tela: aparece o que a própria aula diz. */
  const semResposta = pergunta.fase.fase === 'nada' && !oferta
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const q = texto.trim()
    setVazia(!q)
    if (!q) return
    // O aviso vale mesmo com outra pergunta ainda em andamento.
    setEnviada(q)
    if (pergunta.fase.fase === 'enviando') return
    pergunta.limpar()
    setOferta(null)
    setDoEnvio(agora)
    // As cenas desta aula que já falam disso: sem servidor e sem custo.
    // "Resume o vídeo" e "não entendi essa parte" a própria aula responde.
    const pedido = avisoInteiro(q) ? null : pedidoSobreOVideo(q)
    const local = pedido === 'parte' && !aula.cenas.some((c) => c.id === cenaId) ? null : pedido
    setSobreOVideo(local)
    const achados = avisoInteiro(q) || local ? [] : buscarNasAulas(q, [{ videoId, titulo: '', aula, temTempos, momentos: [] }], 3).filter((a) => a.cena !== null)
    setNaAula(achados)
    // Numa emergência não se espera: a resposta segue, e o aviso já está na tela.
    if (!local && achados.length === 0 && !avisoInteiro(q)) pagar(q, agora)
  }

  return (
    <section className="tirar-duvida" aria-label="Dúvida sobre a aula">
      <form onSubmit={enviar}>
        <label htmlFor="duvida">Tirar dúvida</label>
        <textarea
          id="duvida"
          rows={2}
          maxLength={500}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onFocus={() => {
            lerSalvas()
            if (video.pausar()) setPausado(true)
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey) return
            e.preventDefault()
            e.currentTarget.form!.requestSubmit()
          }}
        />
        <button type="submit" className="principal">
          Tirar dúvida
        </button>
        <p className="aviso-da-cobranca">{avisos.pergunta}</p>
      </form>
      <LinhaDeAjuda />
      {pausado && (
        <p className="video-pausado">
          O vídeo foi pausado.{' '}
          <button
            type="button"
            className="botao-leve"
            onClick={() => {
              setPausado(false)
              video.retomar()
            }}
          >
            Continuar o vídeo
          </button>
        </p>
      )}
      {vazia && <p>Escreva a sua dúvida.</p>}
      <AvisoDeEmergencia pergunta={enviada} />
      {sobreOVideo === 'resumo' && semResposta && (
        <ResumoDoVideo aula={aula} nivel={nivel} irPara={temTempos ? video.irPara : undefined} aoPerguntar={perguntarAIA} />
      )}
      {sobreOVideo === 'parte' && cena && semResposta && (
        <OutroJeitoDaCena cena={cena} nivel={nivel} irPara={temTempos ? video.irPara : undefined} aoPerguntar={perguntarAIA} />
      )}
      {naAula.length > 0 && semResposta && (
        <RespostaDaAula
          achados={naAula}
          aula={aula}
          pergunta={enviada}
          nivel={nivel}
          irPara={temTempos ? video.irPara : undefined}
          aoPerguntar={perguntarAIA}
        />
      )}
      {/* Num pedido de ajuda, a IA só com outro clique. */}
      {naAula.length === 0 && !sobreOVideo && semResposta && avisoInteiro(enviada) && !pedeMetodo(enviada) && (
        <button type="button" className="botao-leve" onClick={perguntarAIA}>
          Perguntar à IA
        </button>
      )}
      {oferta && pergunta.fase.fase === 'nada' && (
        <div className="ja-perguntadas">
          <h3>Você já perguntou algo parecido</h3>
          <ul className="achados-do-hub">
            {oferta.achadas.map((r) => (
              <RespostaGuardada key={r.id} salva={r} nivel={nivel} />
            ))}
          </ul>
          <button
            type="button"
            className="botao-leve"
            onClick={() => {
              setOferta(null)
              pergunta.enviar(oferta.pergunta, false, oferta.momento)
            }}
          >
            Fazer uma pergunta nova à IA
          </button>
        </div>
      )}
      <Andamento pergunta={pergunta} nivel={nivel} conectar="/conectar" irPara={temTempos ? video.irPara : undefined} />
    </section>
  )
}
