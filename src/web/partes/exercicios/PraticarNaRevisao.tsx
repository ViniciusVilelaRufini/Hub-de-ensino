// Praticar dentro da revisão: toma o lugar dela na tela e guarda o ponto quando a pessoa vai ver uma cena.
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Aula, Nivel } from '../../../shared/tipos'
import { montarExercicios, type Exercicio } from './montar'
import { Praticar } from './Praticar'

const sortear = () => Math.floor(Math.random() * 2 ** 31)

type Feita = { exercicios: Exercicio[]; vez: number }

export function usePratica(aula: Aula, nivel: Nivel) {
  /** Cada nível guarda o seu ponto. */
  const [feitas, setFeitas] = useState<Partial<Record<Nivel, Feita>>>({})
  const [aberta, setAberta] = useState(false)
  /** Onde a tela fica depois da troca: no exercício, em uma cena ou de volta ao botão. */
  const destino = useRef<string | null>(null)
  const temMaterial = useMemo(() => montarExercicios(aula, nivel, 1).length > 0, [aula, nivel])
  const atual = feitas[nivel]

  useLayoutEffect(() => {
    const id = destino.current
    destino.current = null
    if (aberta) {
      const tela = document.querySelector('.tela-de-praticar:not([hidden])')
      // O botão que abriu sumiu: sem isto, quem usa teclado voltaria ao começo da página.
      tela?.querySelector('h2')?.focus({ preventScroll: true })
      // Direto no exercício: no celular, o topo do site tomaria um terço da tela.
      tela?.scrollIntoView?.()
      return
    }
    if (!id) return
    const alvo = document.getElementById(id)
    alvo?.focus({ preventScroll: true })
    alvo?.scrollIntoView?.({ block: id === 'botao-praticar' ? 'center' : 'start' })
  }, [aberta])

  const comecar = () => setFeitas({ ...feitas, [nivel]: { exercicios: montarExercicios(aula, nivel, sortear()), vez: (atual?.vez ?? 0) + 1 } })
  return {
    temMaterial,
    aberta: aberta && atual !== undefined,
    exercicios: atual?.exercicios ?? null,
    feitas,
    nivel,
    comecar,
    abrir: () => {
      if (!atual) comecar()
      setAberta(true)
    },
    sair: () => {
      destino.current = 'botao-praticar'
      setFeitas({ ...feitas, [nivel]: undefined })
      setAberta(false)
    },
    verCena: (cenaId: string) => {
      destino.current = `cena-${cenaId}`
      setAberta(false)
    },
  }
}

export function PraticarNaRevisao({ pratica }: { pratica: ReturnType<typeof usePratica> }) {
  return (Object.entries(pratica.feitas) as [Nivel, Feita | undefined][]).map(
    ([nivel, feita]) =>
      feita && (
        <main key={nivel} className="tela-de-praticar" hidden={!pratica.aberta || nivel !== pratica.nivel}>
          <Praticar
            key={feita.vez}
            exercicios={feita.exercicios}
            // Os acertos passam a ser guardados com "Meu aprendizado".
            aoResponder={() => {}}
            aoVerCena={pratica.verCena}
          >
            <button type="button" className="principal" onClick={pratica.comecar}>
              Praticar de novo
            </button>
            <button type="button" className="secundario" onClick={pratica.sair}>
              Terminar
            </button>
          </Praticar>
        </main>
      ),
  )
}
