import type { Aula } from '../../shared/tipos'

export const rodape = (aula: Pick<Aula, 'materia'>) =>
  aula.materia === 'saude'
    ? 'Conteúdo educativo. Não substitui orientação médica.'
    : 'Conteúdo educativo, preparado com IA. Confira as fontes.'
