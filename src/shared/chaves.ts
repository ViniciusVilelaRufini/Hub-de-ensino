import type { Provedor } from './tipos'

/** A mensagem é para a pessoa, e nunca leva a chave. */
export class ChaveInvalida extends Error {
  override name = 'ChaveInvalida'
}

export function conferirChave(p: Provedor | 'youtube', bruta: string): string {
  const chave = bruta.trim()
  const recusar = (mensagem: string): never => {
    throw new ChaveInvalida(mensagem)
  }
  if (!chave) recusar('Cole a chave antes de salvar.')
  if (/\s/.test(chave)) recusar('A chave não pode ter espaços nem quebras de linha. Copie só a chave.')
  if (!/^[\x21-\x7e]+$/.test(chave)) recusar('A chave tem caracteres que não existem em chaves. Copie de novo.')
  if (chave.length < 20 || chave.length > 500) recusar('A chave parece curta ou longa demais. Copie a chave inteira.')
  if (p === 'openai' && chave.startsWith('sk-ant-')) recusar('Essa chave é do Claude. Cole no campo do Claude.')
  if (p === 'claude' && chave.startsWith('sk-') && !chave.startsWith('sk-ant-'))
    recusar('Essa chave é da OpenAI. Cole no campo da OpenAI.')
  if (p === 'youtube' && chave.startsWith('sk-')) recusar('Essa chave é de uma IA. Aqui vai a chave do YouTube.')
  return chave
}
