// A chave gratuita da busca de vídeos: em Conectar IA e, enquanto falta, nos Recomendados.
import { useEffect, useRef, useState } from 'react'
import { lerChaveYoutube, mudarChaveYoutube } from '../api'
import { SEM_SERVIDOR } from '../telas/mensagens'
import { EmDoisPassos } from './EmDoisPassos'

/** A chave da busca de vídeos: não é uma IA e não é obrigatória. */
/** `aoGuardar`: avisa a tela de que já dá para buscar. */
export function ChaveDoYoutube({ aoGuardar }: { aoGuardar?: () => void }) {
  const [final, setFinal] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  /** O botão que espera o servidor. */
  const [ocupado, setOcupado] = useState<'salvar' | 'remover' | null>(null)
  const campo = useRef<HTMLInputElement>(null)
  useEffect(() => {
    lerChaveYoutube().then((c) => setFinal(c.final), () => {})
  }, [])

  const mudar = async (chave: string | null) => {
    setOcupado(chave === null ? 'remover' : 'salvar')
    setErro(null)
    try {
      const r = await mudarChaveYoutube(chave)
      if (r.ok) {
        setFinal(r.valor.final)
        if (campo.current) campo.current.value = ''
        if (chave !== null) aoGuardar?.()
      } else setErro(r.mensagem ?? 'Não deu para fazer essa mudança.')
    } catch {
      setErro(SEM_SERVIDOR)
    }
    setOcupado(null)
  }

  return (
    <section className="cartao-de-conexao surge" aria-labelledby="conexao-youtube">
      <h2 id="conexao-youtube">Busca de vídeos no YouTube</h2>
      <p>
        Opcional e gratuita: com uma chave da YouTube Data API, a pesquisa mostra os vídeos aqui (cota padrão de 100 buscas por dia). Sem
        ela, o resto funciona igual.
      </p>
      <ol className="passos-da-chave">
        <li>
          Entre em{' '}
          <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener noreferrer">
            console.cloud.google.com
          </a>{' '}
          e ative a “YouTube Data API v3”.
        </li>
        <li>Crie uma chave de API e copie.</li>
        <li>Cole aqui e salve.</li>
      </ol>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void mudar(campo.current!.value)
        }}
      >
        <label htmlFor="chave-youtube">Chave do YouTube</label>
        <div>
          <input ref={campo} id="chave-youtube" type="password" autoComplete="new-password" spellCheck={false} />
          <button type="submit" className="principal" disabled={ocupado !== null} aria-busy={ocupado === 'salvar'}>
            Salvar
          </button>
        </div>
      </form>
      {final && (
        <div className="conexao-guardada">
          <p>Chave guardada, termina em {final}</p>
          <div className="botoes">
            <EmDoisPassos className="botao-leve" confirmacao="Confirmar remoção" ocupado={ocupado !== null} esperando={ocupado === 'remover'} aoConfirmar={() => void mudar(null)}>
              Remover
            </EmDoisPassos>
          </div>
        </div>
      )}
      {erro && (
        <p className="erro-do-campo" role="alert">
          {erro}
        </p>
      )}
    </section>
  )
}
