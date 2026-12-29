// Vídeos sobre o que já foi estudado. Os assuntos saem sozinhos das aulas guardadas neste navegador;
// a busca é a gratuita do YouTube (o servidor guarda cada uma por 24 horas). Nada de IA.
import { useEffect, useRef, useState } from 'react'
import { avisoInteiro, pedeMetodo } from '../../shared/emergencia'
import { radicais } from '../../shared/radicais'
import { pesquisar } from '../api'
import { guardados, type Guardado } from '../guardados'
import { Cabecalho } from '../partes/Cabecalho'
import { ChaveDoYoutube } from '../partes/ChaveDoYoutube'
import { Esqueleto } from '../partes/Esqueleto'
import type { Parte } from '../partes/Parte'
import { rodape } from '../partes/rodape'
import { CartaoDoAchado, FALHA_DOS_VIDEOS, type ErroDeVideo, type Video } from '../partes/VideoAchado'
import { RODAPE_GERAL } from './mensagens'

/** Quantos assuntos são buscados por vez: cada um gasta uma das buscas do dia. */
const DE_CADA_VEZ = 3
const POR_BLOCO = 4

type Assunto = { chave: string; nome: string; estudado: Guardado }

/** O assunto é a raiz do mapa da aula (curta e sem o enfeite do título do vídeo). Iguais viram um. */
function assuntosDe(estudados: Guardado[]): Assunto[] {
  const vistos = new Map<string, Assunto>()
  for (const estudado of estudados) {
    // Aula em que não se achou assunto (um clipe, por exemplo) não recomenda nada.
    if (estudado.aula.cenas.length === 0) continue
    const nome = (estudado.aula.mapa.raiz.trim() || estudado.legenda.titulo.trim()).slice(0, 300)
    const chave = radicais(nome) || nome.toLowerCase()
    if (!chave || vistos.has(chave) || avisoInteiro(nome) || pedeMetodo(nome)) continue
    vistos.set(chave, { chave, nome, estudado })
  }
  return [...vistos.values()]
}

export function Recomendados() {
  const [estudados] = useState(() => guardados.listar())
  const [assuntos] = useState(() => assuntosDe(estudados))
  const [quantos, setQuantos] = useState(DE_CADA_VEZ)
  const [achados, setAchados] = useState<Record<string, Parte<Video, ErroDeVideo>>>({})
  const pedidos = useRef(new Set<string>())
  const visiveis = assuntos.slice(0, quantos)
  const semChave = Object.values(achados).some((p) => p && 'erro' in p && p.erro === 'sem-chave')

  useEffect(() => {
    if (semChave) return
    for (const { chave, nome } of assuntos.slice(0, quantos)) {
      if (pedidos.current.has(chave)) continue
      pedidos.current.add(chave)
      const chegou = (parte: Parte<Video, ErroDeVideo>) => setAchados((antes) => ({ ...antes, [chave]: parte }))
      pesquisar<Video, ErroDeVideo>('videos', nome, new AbortController().signal).then(
        (r) => chegou(r.ok ? { itens: r.valor } : { erro: r.erro }),
        () => chegou({ erro: 'indisponivel' }),
      )
    }
  }, [assuntos, quantos, semChave])

  /** Com a chave guardada aqui mesmo, os vídeos entram sem sair da tela. */
  const buscarDeNovo = () => {
    pedidos.current.clear()
    setAchados({})
  }

  // Fora os já estudados e os que um bloco acima já mostrou. Um bloco só aparece depois dos de cima,
  // para os vídeos não trocarem de lugar.
  const usados = new Set(estudados.map((g) => g.legenda.videoId))
  let esperando = false
  const blocos = visiveis.map((assunto) => {
    const parte = achados[assunto.chave]
    if (!parte) esperando = true
    let videos: Video[] | null = null
    if (!esperando && parte && 'itens' in parte) {
      videos = []
      for (const v of parte.itens) {
        if (videos.length === POR_BLOCO) break
        if (usados.has(v.videoId)) continue
        usados.add(v.videoId)
        videos.push(v)
      }
    }
    const erro = parte && 'erro' in parte ? parte.erro : null
    return { ...assunto, videos, erro }
  })

  const deSaude = visiveis.find((a) => a.estudado.aula.materia === 'saude')

  return (
    <div className="tela entrada pesquisa">
      <Cabecalho atual="/recomendados" />
      <main>
        <h1 className="surge">
          Para <em>continuar.</em>
        </h1>
        {estudados.length === 0 ? (
          <div className="sem-videos">
            <p>Estude um vídeo e aqui aparecem outros sobre o mesmo assunto.</p>
            <a href="/">Estudar o primeiro vídeo</a>
          </div>
        ) : assuntos.length === 0 ? (
          <p>Não há assunto para recomendar agora.</p>
        ) : semChave ? (
          <div className="ativar-videos">
            <p role="status">
              Já sabemos os seus assuntos: {assuntos.slice(0, DE_CADA_VEZ).map((a) => a.nome).join(', ')}. Falta só a chave gratuita do YouTube para os
              vídeos aparecerem aqui dentro.
            </p>
            <ChaveDoYoutube aoGuardar={buscarDeNovo} />
          </div>
        ) : (
          <>
            <div className="partes-da-pesquisa">
              {blocos.map((b) => (
                <section key={b.chave} className="parte-da-pesquisa" aria-label={b.nome}>
                  <h2>{b.nome}</h2>
                  <div aria-live="polite">
                    <p className="porque-estudou">{`Porque você estudou: ${b.estudado.legenda.titulo}`}</p>
                    {b.erro ? (
                      <p>{FALHA_DOS_VIDEOS[b.erro] ?? FALHA_DOS_VIDEOS.indisponivel}</p>
                    ) : b.videos === null ? (
                      <>
                        <p className="so-leitor">Buscando vídeos…</p>
                        <Esqueleto quantos={POR_BLOCO} forma="video" />
                      </>
                    ) : b.videos.length === 0 ? (
                      <p>Nenhum vídeo novo sobre este assunto.</p>
                    ) : (
                      <ul className="achados-de-video">
                        {b.videos.map((v) => (
                          <CartaoDoAchado key={v.videoId} video={v} nivel={b.estudado.nivel} momento={b.estudado.momento} />
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              ))}
            </div>
            {quantos < assuntos.length && (
              <button type="button" className="botao-leve mais-assuntos" onClick={() => setQuantos((n) => n + DE_CADA_VEZ)}>
                Mostrar mais assuntos
              </button>
            )}
          </>
        )}
        <footer>
          <p>{deSaude ? rodape(deSaude.estudado.aula) : RODAPE_GERAL}</p>
        </footer>
      </main>
    </div>
  )
}
