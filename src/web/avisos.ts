// O que se diz antes de cada pedido à IA: quem paga depende da conexão em uso.
import { useNoPlano } from './plano'

const PLANO = 'usa os limites do seu plano do ChatGPT (ou créditos, se você permitir)'

const COM_COBRANCA = {
  pergunta: 'Responder com a IA usa a sua conta de IA e é cobrado nela. O que já está guardado no hub sai de graça.',
  aula: 'Ler a legenda é grátis. Preparar a aula usa a sua conta de IA, e o uso é cobrado nela.',
  artigo: 'Entender este artigo usa a sua conta de IA e é cobrado nela. A IA lê só o resumo.',
  novaAula: 'Uma aula nova é preparada com a legenda guardada. Isso usa a sua conta de IA, e o uso é cobrado nela.',
  refazer: 'Pesquisar de novo com a IA (é cobrado)',
  conectar: 'O uso é cobrado na conta que você conectar.',
  limite: 'A IA está com pedidos demais agora. Tente de novo em alguns minutos.',
  limiteDaAula: 'O provedor de IA limitou os pedidos por agora. Espere um pouco e tente de novo.',
}

const NO_PLANO: typeof COM_COBRANCA = {
  pergunta: `Responder com a IA ${PLANO}. O que já está guardado no hub sai de graça.`,
  aula: `Ler a legenda é grátis. Preparar a aula ${PLANO}.`,
  artigo: `Entender este artigo ${PLANO}. A IA lê só o resumo.`,
  novaAula: `Uma aula nova é preparada com a legenda guardada. Isso ${PLANO}.`,
  refazer: 'Pesquisar de novo com a IA (usa o seu plano)',
  conectar: 'O uso conta nos limites do seu plano do ChatGPT (ou créditos, se você permitir).',
  limite: 'O limite de uso do plano do ChatGPT (ou o deste aplicativo) foi atingido. Veja em Gerenciar uso.',
  limiteDaAula: 'O limite de uso do plano do ChatGPT (ou o deste aplicativo) foi atingido. Veja em Gerenciar uso.',
}

export const useAvisos = () => (useNoPlano() ? NO_PLANO : COM_COBRANCA)
