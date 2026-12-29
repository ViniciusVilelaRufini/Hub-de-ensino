// Os painéis ao lado do vídeo: explicação, diagrama e mapa; e a visão de resumo.
import type { Aula, Nivel } from '../../shared/tipos'
import { DiagramaView } from './diagramas/DiagramaView'
import { Explicacao } from './Explicacao'
import { Fontes } from './Fontes'
import { Mapa } from './Mapa'
import type { usePaineis } from './usePaineis'

export function Paineis({ paineis, aula, nivel, t }: { paineis: ReturnType<typeof usePaineis>; aula: Aula; nivel: Nivel; t: number }) {
  const { cena, presa, aviso, movimento } = paineis
  return (
    <aside className={`paineis${presa ? ' presos' : ''}`} aria-label="Painéis">
      <div className="paineis-topo">
        <button type="button" className="fixar" aria-pressed={presa} disabled={!cena} onClick={presa ? paineis.soltar : paineis.fixar}>
          {presa ? 'Soltar' : 'Fixar'}
        </button>
      </div>
      {aviso && <p className={`aviso${presa ? ' aviso-fixado' : ''}`}>{aviso}</p>}
      {cena && (
        <section>
          <h2>O que está acontecendo</h2>
          <Explicacao
            cena={cena}
            nivel={nivel}
            glossario={aula.glossario}
            outroJeito={paineis.outroJeito}
            aoTrocarJeito={paineis.trocarJeito}
            tamanho="medio"
            fontes={aula.fontes}
            saude={aula.materia === 'saude'}
            aoAbrirFontes={paineis.fixar}
            movimento={movimento}
          />
        </section>
      )}
      {cena?.diagrama[nivel] && (
        <section>
          <h2>Diagrama</h2>
          {/* Explorar fixa a cena, para o desenho não trocar na mão de quem mexe. */}
          <DiagramaView diagrama={cena.diagrama[nivel]} movimento={movimento} aoExplorar={() => presa || paineis.fixar()} />
        </section>
      )}
      <section>
        <h2>Mapa mental</h2>
        <Mapa aula={aula} nivel={nivel} cenaAtualId={cena?.id ?? null} ate={t} movimento={movimento} />
      </section>
    </aside>
  )
}

/** Resumo e mapa completo: no fim, antes dele a pedido, e nas aulas sem tempos. */
export function PainelResumo({ aula, nivel, aviso }: { aula: Aula; nivel: Nivel; aviso?: string }) {
  return (
    <aside className="paineis" aria-label="Resumo do vídeo">
      {aviso && <p className="aviso">{aviso}</p>}
      <section>
        <h2>Resumo</h2>
        <p>{aula.resumo[nivel]}</p>
        <Fontes fontes={aula.fontes} />
      </section>
      <section>
        <h2>Mapa completo</h2>
        <Mapa aula={aula} nivel={nivel} cenaAtualId={null} ate={null} movimento={{ tocando: true, pular: false }} />
      </section>
    </aside>
  )
}
