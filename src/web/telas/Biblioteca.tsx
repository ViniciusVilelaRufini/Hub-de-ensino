// Minha biblioteca: todos os vídeos estudados. O filtro acha aulas salvas; não escolhe o assunto de nenhuma.
import { useEffect, useState } from 'react'
import { NOMES_AREAS, type Area } from '../../shared/tipos'
import { guardados, type Guardado } from '../guardados'
import { AvisoDeIlegiveis } from '../partes/AvisoDeIlegiveis'
import { Cabecalho } from '../partes/Cabecalho'
import { LinhaDeAjuda } from '../partes/LinhaDeAjuda'
import { CartaoDeVideo } from '../partes/CartaoDeVideo'
import { Escolha } from '../partes/Escolha'
import { apagarVideo } from '../refazer'
import { RODAPE_GERAL } from './mensagens'

type Filtro = Area | 'todas'

const semAcentos = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR')

export function filtrar(lista: Guardado[], busca: string, materia: Filtro): Guardado[] {
  const termo = semAcentos(busca.trim())
  return lista.filter((g) => (materia === 'todas' || g.aula.materia === materia) && semAcentos(g.legenda.titulo).includes(termo))
}

export function Biblioteca() {
  const [videos, setVideos] = useState(guardados.listar)
  const [ilegiveis] = useState(guardados.contarIlegiveis)
  const [busca, setBusca] = useState('')
  const [materia, setMateria] = useState<Filtro>('todas')
  // A tela anterior grava ao sair, o que só acontece depois desta aparecer.
  useEffect(() => setVideos(guardados.listar()), [])

  const areas = [...new Set(videos.map((v) => v.aula.materia))].sort((a, b) => NOMES_AREAS[a].localeCompare(NOMES_AREAS[b], 'pt-BR'))
  // A área escolhida pode ter ficado sem vídeo.
  const escolhida = materia !== 'todas' && !areas.includes(materia) ? 'todas' : materia
  const achados = filtrar(videos, busca, escolhida)

  return (
    <div className="tela entrada biblioteca">
      <Cabecalho atual="/biblioteca" />
      <main>
        <h1 className="surge">
          Minha <em>biblioteca</em>
        </h1>
        <section className="estudados" aria-label="Vídeos estudados">
          <AvisoDeIlegiveis quantas={ilegiveis} />
          {videos.length === 0 ? (
            <div className="sem-videos">
              <p>Nenhum vídeo por aqui ainda.</p>
              <p>
                As aulas ficam no navegador e no endereço em que foram preparadas: use sempre o mesmo. Aula já paga, preparada de novo com a
                mesma IA, volta do hub sem custo.
              </p>
              <p>
                <a href="/">Cole um link no início</a> para começar.
              </p>
            </div>
          ) : (
            <>
              <LinhaDeAjuda />
              <div className="busca-da-biblioteca">
                <label>
                  Buscar pelo título
                  <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} />
                </label>
                <Escolha<Filtro>
                  rotulo="Área"
                  opcoes={[['todas', 'Todas'], ...areas.map((a): [Filtro, string] => [a, NOMES_AREAS[a]])]}
                  valor={escolhida}
                  aoEscolher={setMateria}
                />
              </div>
              {achados.length > 0 ? (
                <ul>
                  {achados.map((v) => (
                    <CartaoDeVideo
                      key={v.legenda.videoId}
                      registro={v}
                      naBiblioteca
                      aoRemover={() => {
                        apagarVideo(v.legenda.videoId)
                        setVideos(guardados.listar())
                      }}
                    />
                  ))}
                </ul>
              ) : (
                <div className="sem-videos" role="status">
                  <p>Nenhum vídeo encontrado.</p>
                  <button
                    type="button"
                    className="botao-leve"
                    onClick={() => {
                      setBusca('')
                      setMateria('todas')
                    }}
                  >
                    Limpar busca
                  </button>
                </div>
              )}
            </>
          )}
        </section>
        <footer>
          <p>{RODAPE_GERAL}</p>
        </footer>
      </main>
    </div>
  )
}
