import { useEffect, useRef, useState } from 'react'
import { videoPronto } from '../shared/aulaPronta'
import { lerConexoes } from './api'
import { guardados } from './guardados'
import { AULA_NOVA, AvisoDeGeracao } from './partes/AvisoDeGeracao'
import { SeletorDeTema } from './partes/SeletorDeTema'
import { aulaEmMemoria, cancelar, esquecerTranscricoes, lerPreparo } from './preparo'
import { interceptarLinks, ligarRota, navegar, useEndereco } from './rota'
import { Assistir } from './telas/Assistir'
import { Biblioteca } from './telas/Biblioteca'
import { ConectarIA } from './telas/ConectarIA'
import { Demonstracao } from './telas/Demonstracao'
import { Entrar } from './telas/Entrar'
import { Inicio } from './telas/Inicio'
import { JanelaDosPaineis } from './telas/Paineis'
import { Pesquisar } from './telas/Pesquisar'
import { Preparacao } from './telas/Preparacao'
import { Recomendados } from './telas/Recomendados'
import { Revisao } from './telas/Revisao'
import { RevisaoDoDia } from './telas/RevisaoDoDia'

const NOME = 'Hub de ensino'

export function App() {
  const endereco = useEndereco()
  const [caminho = '/', consulta] = endereco.split('?')
  const rota = caminho.replace(/(?<=.)\/$/, '')
  const busca = consulta ? `?${consulta}` : ''
  const video = /^\/assistir\/([A-Za-z0-9_-]{11})$/.exec(rota)?.[1]
  const emRevisao = /^\/revisao\/([A-Za-z0-9_-]{11})$/.exec(rota)?.[1]
  /** O endereço antigo da revisão. */
  const revisaoAntiga = video && new URLSearchParams(consulta).has('revisar') ? video : null
  const soPaineis = /^\/paineis\/([A-Za-z0-9_-]{11})$/.exec(rota)?.[1]
  const emPreparo = /^\/preparar\/([A-Za-z0-9_-]{11})$/.exec(rota)?.[1]

  useEffect(ligarRota, [])
  useEffect(() => {
    document.addEventListener('click', interceptarLinks)
    return () => document.removeEventListener('click', interceptarLinks)
  }, [])

  /** Muda quando a aula aberta foi refeita: a tela monta de novo, com a nova. */
  const [abertura, setAbertura] = useState(0)
  useEffect(() => {
    const reabrir = () => setAbertura((n) => n + 1)
    window.addEventListener(AULA_NOVA, reabrir)
    return () => window.removeEventListener(AULA_NOVA, reabrir)
  }, [])

  useEffect(() => {
    if (revisaoAntiga) navegar(`/revisao/${revisaoAntiga}`, { substituir: true })
  }, [revisaoAntiga])

  // Quem paga cada pedido é o que o servidor diz: outra aba pode ter trocado a conexão.
  const pedeIA = rota === '/' || rota === '/pesquisar' || rota === '/conectar' || !!video || !!emPreparo
  useEffect(() => {
    if (!pedeIA) return
    const conferir = () => void lerConexoes().catch(() => {})
    conferir()
    window.addEventListener('focus', conferir)
    return () => window.removeEventListener('focus', conferir)
  }, [rota, pedeIA])

  const anterior = useRef(rota)
  useEffect(() => {
    if (anterior.current === rota) return
    // Sair da preparação desiste do que ainda não custou. Uma geração em andamento segue: o
    // Voltar do navegador não pode jogar fora uma aula já sendo paga (os botões de cancelar chamam `cancelar`).
    const preparo = lerPreparo()
    if (preparo && preparo.fase !== 'gerando' && anterior.current === `/preparar/${preparo.id}`) cancelar()
    // A transcrição colada só sobrevive à ida a Conectar IA: quem desiste não a encontra de volta.
    if (rota !== '/conectar' && !rota.startsWith('/preparar/')) esquecerTranscricoes()
    anterior.current = rota
    const titulo = document.querySelector('h1')
    titulo?.setAttribute('tabindex', '-1')
    // A rolagem é da troca de tela: no Voltar, o foco não pode levar de novo para o alto.
    titulo?.focus({ preventScroll: true })
  }, [rota])

  useEffect(() => {
    const id = video ?? emRevisao
    const pagina = id
      ? ((guardados.ler(id) ?? aulaEmMemoria(id))?.legenda.titulo ?? (id === videoPronto.id ? videoPronto.titulo : 'Vídeo'))
      : emPreparo
        ? 'Preparação'
        : soPaineis
          ? 'Painéis'
          : rota === '/conectar'
          ? 'Conectar IA'
          : rota === '/entrar'
            ? 'Entrar'
          : rota === '/demonstracao'
            ? 'Demonstração'
            : rota === '/hoje'
              ? 'Revisão do dia'
              : rota === '/biblioteca'
                ? 'Biblioteca'
                : rota === '/recomendados'
                  ? 'Recomendados'
                : rota === '/pesquisar'
                  ? 'Pesquisa'
            : rota === '/'
              ? ''
              : 'Página não encontrada'
    document.title = pagina ? `${pagina} · ${NOME}` : NOME
  }, [rota, video, emRevisao, emPreparo, soPaineis])

  return (
    <>
      <AvisoDeGeracao rota={rota} />
      {tela()}
    </>
  )

  function tela() {
    if (rota === '/') return <Inicio key={endereco} busca={busca} />
    if (rota === '/demonstracao') return <Demonstracao />
    if (soPaineis) return <JanelaDosPaineis key={soPaineis} videoId={soPaineis} />
    if (rota === '/hoje') return <RevisaoDoDia />
    if (rota === '/biblioteca') return <Biblioteca />
    if (rota === '/recomendados') return <Recomendados />
    if (rota === '/pesquisar') return <Pesquisar busca={busca} />
    if (rota === '/conectar') return <ConectarIA busca={busca} />
    if (rota === '/entrar') return <Entrar />
    if (revisaoAntiga) return null
    if (emRevisao) return <Revisao key={emRevisao} videoId={emRevisao} />
    if (video) return <Assistir key={`${video}:${abertura}`} videoId={video} busca={busca} />
    if (emPreparo) return <Preparacao key={emPreparo} id={emPreparo} busca={busca} />

    return (
      <main className="nao-encontrada">
        <h1>Página não encontrada</h1>
        <a href="/">Ir para o início</a>
        <SeletorDeTema />
      </main>
    )
  }
}
