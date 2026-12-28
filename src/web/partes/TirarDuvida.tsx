// "Tirar dúvida" ao lado da aula: primeiro a própria aula, de graça; depois o hub e a IA.
import { avisoInteiro } from '../../shared/emergencia'
import { useState, type FormEvent } from 'react'
import type { Aula, Nivel } from '../../shared/tipos'
import { buscarNasAulas, type Achado } from '../buscaNasAulas'
import { emMinutos } from './tempo'
import { LinhaDeAjuda } from './LinhaDeAjuda'
import { Andamento, AVISO_DA_PERGUNTA, AvisoDeEmergencia, usePergunta } from './Resposta'

export type VideoDaDuvida = {
  /** Pausa e diz se estava tocando. */
  pausar(): boolean
  retomar(): void
  irPara(t: number): void
}

export function TirarDuvida({
  videoId,
  aula,
  temTempos,
  cenaId,
  nivel,
  video,
}: {
  videoId: string
  aula: Aula
  temTempos: boolean
  cenaId: string | null
  nivel: Nivel
  video: VideoDaDuvida
}) {
  const [texto, setTexto] = useState('')
  const [enviada, setEnviada] = useState('')
  const [naAula, setNaAula] = useState<Achado[]>([])
  const [pausado, setPausado] = useState(false)
  const [vazia, setVazia] = useState(false)
  const pergunta = usePergunta({ videoId, cenaId })

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const q = texto.trim()
    setVazia(!q)
    if (!q) return
    // O aviso vale mesmo com outra pergunta ainda em andamento.
    setEnviada(q)
    if (pergunta.fase.fase === 'enviando') return
    pergunta.limpar()
    // As cenas desta aula que já falam disso: sem servidor e sem custo.
    const achados = avisoInteiro(q) ? [] : buscarNasAulas(q, [{ videoId, titulo: '', aula, temTempos, momentos: [] }], 3).filter((a) => a.cena !== null)
    setNaAula(achados)
    // Numa emergência não se espera: a resposta segue, e o aviso já está na tela.
    if (achados.length === 0) pergunta.enviar(q)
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
        <p className="aviso-da-cobranca">{AVISO_DA_PERGUNTA}</p>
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
      {naAula.length > 0 && pergunta.fase.fase === 'nada' && (
        <div className="nesta-aula">
          <p>Nesta aula, sem custo:</p>
          <ul>
            {naAula.map((a) => (
              <li key={a.chave}>
                <strong>{a.cena}</strong>
                <span>{a.trecho}</span>
                {temTempos && a.inicio !== null && (
                  <button type="button" className="botao-leve" onClick={() => video.irPara(a.inicio!)}>
                    {`Ver no vídeo (${emMinutos(a.inicio)})`}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <button type="button" className="botao-leve" onClick={() => pergunta.enviar(enviada)}>
            Perguntar à IA mesmo assim
          </button>
        </div>
      )}
      <Andamento pergunta={pergunta} nivel={nivel} conectar="/conectar" />
    </section>
  )
}
