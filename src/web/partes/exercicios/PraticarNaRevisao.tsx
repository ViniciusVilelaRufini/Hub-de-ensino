// Praticar dentro da revisão: toma o lugar dela na tela e guarda o ponto quando a pessoa vai ver uma cena.
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Aula, Nivel } from '../../../shared/tipos'
import { montarExercicios, type Exercicio } from './montar'
import { Praticar } from './Praticar'

const sortear = () => Math.floor(Math.random() * 2 ** 31)

export function usePratica(aula: Aula, nivel: Nivel) {
  const [feita, setFeita] = useState<{ exercicios: Exercicio[]; nivel: Nivel; vez: number } | null>(null)
  const [aberta, setAberta] = useState(false)
  /** Onde a tela fica depois da troca: no topo, em uma cena ou de volta ao botão. */
  const destino = useRef<string | null>(null)
  const temMaterial = useMemo(() => montarExercicios(aula, nivel, 1).length > 0, [aula, nivel])
  // Trocar de nível deixa os exercícios do outro para trás.
  const atual = feita?.nivel === nivel ? feita : null

  useLayoutEffect(() => {
    const id = destino.current
    destino.current = null
    if (aberta) {
      // Direto no exercício: no celular, o topo do site tomaria um terço da tela.
      document.querySelector('.tela-de-praticar')?.scrollIntoView?.()
      return
    }
    if (!id) return
    const alvo = document.getElementById(id)
    alvo?.focus({ preventScroll: true })
    alvo?.scrollIntoView?.({ block: id === 'botao-praticar' ? 'center' : 'start' })
  }, [aberta])

  const comecar = () => setFeita({ exercicios: montarExercicios(aula, nivel, sortear()), nivel, vez: (feita?.vez ?? 0) + 1 })
  return {
    temMaterial,
    aberta: aberta && atual !== null,
    exercicios: atual?.exercicios ?? null,
    vez: atual?.vez ?? 0,
    comecar,
    abrir: () => {
      if (!atual) comecar()
      setAberta(true)
    },
    sair: () => {
      destino.current = 'botao-praticar'
      setFeita(null)
      setAberta(false)
    },
    verCena: (cenaId: string) => {
      destino.current = `cena-${cenaId}`
      setAberta(false)
    },
  }
}

export function PraticarNaRevisao({ pratica }: { pratica: ReturnType<typeof usePratica> }) {
  if (!pratica.exercicios) return null
  return (
    <main className="tela-de-praticar" hidden={!pratica.aberta}>
      <Praticar
        key={pratica.vez}
        exercicios={pratica.exercicios}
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
  )
}
