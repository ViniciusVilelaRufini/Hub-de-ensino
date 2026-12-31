// Praticar dentro da revisão: toma o lugar dela na tela e guarda o ponto quando a pessoa vai ver uma cena.
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Aula, Nivel } from '../../../shared/tipos'
import { fechar, navegar, useEndereco } from '../../rota'
import { montarExercicios, type Exercicio } from './montar'
import { Praticar } from './Praticar'

const sortear = () => Math.floor(Math.random() * 2 ** 31)

type Feita = { exercicios: Exercicio[]; vez: number }

/** Aberta é um lugar no histórico: o Voltar do navegador fecha, o Avançar reabre. */
const ABERTA = '?praticar=1'

function irAte(id: string, block: ScrollLogicalPosition) {
  const alvo = document.getElementById(id)
  alvo?.focus({ preventScroll: true })
  alvo?.scrollIntoView?.({ block })
}

export function usePratica(aula: Aula, nivel: Nivel) {
  /** Cada nível guarda o seu ponto. */
  const [feitas, setFeitas] = useState<Partial<Record<Nivel, Feita>>>({})
  const pedida = new URLSearchParams(useEndereco().split('?')[1]).has('praticar')
  const temMaterial = useMemo(() => montarExercicios(aula, nivel, 1).length > 0, [aula, nivel])
  const atual = feitas[nivel]
  const aberta = pedida && atual !== undefined

  // Também ao recarregar a página com os exercícios abertos.
  useLayoutEffect(() => {
    if (pedida && temMaterial) setFeitas((f) => (f[nivel] ? f : { ...f, [nivel]: { exercicios: montarExercicios(aula, nivel, sortear()), vez: 1 } }))
  }, [pedida, temMaterial, aula, nivel])

  const estavaAberta = useRef(false)
  useLayoutEffect(() => {
    if (aberta) {
      const tela = document.querySelector('.tela-de-praticar:not([hidden])')
      // O botão que abriu sumiu: sem isto, quem usa teclado voltaria ao começo da página.
      tela?.querySelector('h2')?.focus({ preventScroll: true })
      // Direto no exercício: no celular, o topo do site tomaria um terço da tela.
      tela?.scrollIntoView?.()
    } else if (estavaAberta.current) document.getElementById('botao-praticar')?.focus({ preventScroll: true })
    estavaAberta.current = aberta
  }, [aberta])

  const fecharE = (depois: () => void) => fechar(window.location.pathname, depois)
  return {
    temMaterial,
    aberta,
    exercicios: atual?.exercicios ?? null,
    feitas,
    nivel,
    comecar: () => setFeitas({ ...feitas, [nivel]: { exercicios: montarExercicios(aula, nivel, sortear()), vez: (atual?.vez ?? 0) + 1 } }),
    abrir: () => navegar(window.location.pathname + ABERTA, { sobre: true }),
    sair: () =>
      fecharE(() => {
        setFeitas((f) => ({ ...f, [nivel]: undefined }))
        irAte('botao-praticar', 'nearest')
      }),
    verCena: (cenaId: string) => fecharE(() => irAte(`cena-${cenaId}`, 'start')),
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
