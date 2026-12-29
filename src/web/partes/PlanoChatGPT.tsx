import { USO_DO_CHATGPT, usandoOPlano } from '../plano'

/** Perto de cada pedido à IA, quando ele sai do plano da pessoa. */
export function PlanoChatGPT({ limite = false }: { limite?: boolean }) {
  if (!usandoOPlano()) return null
  return (
    <p className="plano-chatgpt">
      <span>{limite ? 'O limite de uso do plano do ChatGPT foi atingido.' : 'Usando o plano do ChatGPT.'}</span>{' '}
      <a className={limite ? 'principal' : 'link'} href={USO_DO_CHATGPT} target="_blank" rel="noopener noreferrer">
        Gerenciar uso
      </a>
    </p>
  )
}
