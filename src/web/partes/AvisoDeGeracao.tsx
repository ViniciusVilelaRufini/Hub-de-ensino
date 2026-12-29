// A aula que continua sendo preparada depois de a pessoa sair da preparação (pelo Voltar do
// navegador, por exemplo): já pode estar sendo cobrada, então só o botão cancela.
import { useSyncExternalStore } from 'react'
import { enderecoDePreparo } from '../telas/comecar'
import { assinar, cancelar, lerPreparo } from '../preparo'
import { cliqueSimples, navegar } from '../rota'

export const AULA_NOVA = 'hub:aula-nova'

export function AvisoDeGeracao({ rota }: { rota: string }) {
  const preparo = useSyncExternalStore(assinar, lerPreparo)
  if (!preparo || rota === `/preparar/${preparo.id}`) return null
  const { fase, id, escolhas, legenda } = preparo
  if (fase !== 'gerando' && fase !== 'pronta' && fase !== 'falhou') return null
  return (
    <div className="aviso-de-geracao" role="status" aria-label="Aula em preparação">
      {fase === 'gerando' ? (
        <>
          <p>
            A aula de “{legenda?.titulo}” continua sendo preparada.
            {rota.startsWith('/preparar/') && ' Começar outra agora cancela esta.'}
          </p>
          <a href={enderecoDePreparo(id, escolhas)}>Voltar à preparação</a>
          <button type="button" className="botao-leve" onClick={cancelar}>
            Cancelar a preparação
          </button>
        </>
      ) : (
        <>
          {fase === 'pronta' ? (
            <>
              <p>A aula ficou pronta.</p>
              <a href={`/assistir/${id}`} onClick={(e) => {
                if (!cliqueSimples(e)) return
                e.preventDefault()
                navegar(`/assistir/${id}`, {
                  junto: () => {
                    // Quem já está nesta aula recebe a versão nova, e não a que estava aberta.
                    window.dispatchEvent(new Event(AULA_NOVA))
                    cancelar()
                  },
                })
              }}>
                Abrir a aula
              </a>
            </>
          ) : (
            <>
              <p>A preparação da aula não deu certo.</p>
              <a href={enderecoDePreparo(id, escolhas)}>Ver o que aconteceu</a>
            </>
          )}
          <button type="button" className="botao-leve" onClick={cancelar}>
            Fechar
          </button>
        </>
      )}
    </div>
  )
}
