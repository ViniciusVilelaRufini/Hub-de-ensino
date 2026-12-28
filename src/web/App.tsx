import { useEffect, useRef } from 'react'
import { videoPronto } from '../shared/aulaPronta'
import { guardados } from './guardados'
import { aulaEmMemoria, cancelar, esquecerTranscricoes, lerPreparo } from './preparo'
import { interceptarLinks, useEndereco } from './rota'
import { Assistir } from './telas/Assistir'
import { ConectarIA } from './telas/ConectarIA'
import { Demonstracao } from './telas/Demonstracao'
import { Inicio } from './telas/Inicio'
import { Preparacao } from './telas/Preparacao'

const NOME = 'Hub de ensino'

export function App() {
  const endereco = useEndereco()
  const [caminho = '/', consulta] = endereco.split('?')
  const rota = caminho.replace(/(?<=.)\/$/, '')
  const busca = consulta ? `?${consulta}` : ''
  const video = /^\/assistir\/([A-Za-z0-9_-]{11})$/.exec(rota)?.[1]
  const emPreparo = /^\/preparar\/([A-Za-z0-9_-]{11})$/.exec(rota)?.[1]

  useEffect(() => {
    document.addEventListener('click', interceptarLinks)
    return () => document.removeEventListener('click', interceptarLinks)
  }, [])

  const anterior = useRef(rota)
  useEffect(() => {
    if (anterior.current === rota) return
    // Sair da preparação interrompe a geração.
    const de = lerPreparo()?.id
    if (de && anterior.current === `/preparar/${de}`) cancelar()
    // A transcrição colada só sobrevive à ida a Conectar IA: quem desiste não a encontra de volta.
    if (rota !== '/conectar' && !rota.startsWith('/preparar/')) esquecerTranscricoes()
    anterior.current = rota
    const titulo = document.querySelector('h1')
    titulo?.setAttribute('tabindex', '-1')
    titulo?.focus()
  }, [rota])

  useEffect(() => {
    const tituloDoVideo = () =>
      (guardados.ler(video!) ?? aulaEmMemoria(video!))?.legenda.titulo ?? (video === videoPronto.id ? videoPronto.titulo : 'Vídeo')
    const pagina = video
      ? tituloDoVideo()
      : emPreparo
        ? 'Preparação'
        : rota === '/conectar'
          ? 'Conectar IA'
          : rota === '/demonstracao'
            ? 'Demonstração'
            : rota === '/'
              ? ''
              : 'Página não encontrada'
    document.title = pagina ? `${pagina} · ${NOME}` : NOME
  }, [rota, video, emPreparo])

  if (rota === '/') return <Inicio key={endereco} busca={busca} />
  if (rota === '/demonstracao') return <Demonstracao />
  if (rota === '/conectar') return <ConectarIA busca={busca} />
  if (video) return <Assistir key={video} videoId={video} busca={busca} />
  if (emPreparo) return <Preparacao key={emPreparo} id={emPreparo} busca={busca} />

  return (
    <main className="nao-encontrada">
      <h1>Página não encontrada</h1>
      <a href="/">Ir para o início</a>
    </main>
  )
}
