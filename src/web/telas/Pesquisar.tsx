// Pesquisar um assunto: primeiro o que já está no hub, depois vídeos e artigos. Cada parte carrega e falha
// sozinha. O que vem do YouTube é texto de fora: aparece só como texto.
import { useAvisos } from '../avisos'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { avisoInteiro, pedeMetodo } from '../../shared/emergencia'
import { lerEntrada } from '../../shared/entrada'
import { extrairTempo } from '../../shared/link'
import type { Nivel } from '../../shared/tipos'
import { Artigos } from '../partes/Artigos'
import { Cabecalho } from '../partes/Cabecalho'
import { Escolha } from '../partes/Escolha'
import { Esqueleto } from '../partes/Esqueleto'
import { LinhaDeAjuda } from '../partes/LinhaDeAjuda'
import { NoSeuHub } from '../partes/NoSeuHub'
import { Andamento, AvisoDeEmergencia, usePergunta } from '../partes/Resposta'
import { Secao, useParte } from '../partes/Parte'
import { CartaoDoAchado, FALHA_DOS_VIDEOS, type ErroDeVideo, type Video } from '../partes/VideoAchado'
import type { Guardado } from '../guardados'
import { navegar } from '../rota'
import { enderecoDePreparo } from './comecar'
import { RODAPE_GERAL } from './mensagens'

/** Quantos vídeos o servidor pede ao YouTube. */
const DE_CADA_BUSCA = 8

type Escolhas = { nivel: Nivel; momento: Guardado['momento'] }
/** A resposta escrita, com fontes. Só com o clique: pode ser cobrada. */
function ComFontes({ q, inicial, conectar }: { q: string; inicial: Nivel; conectar: string }) {
  const avisos = useAvisos()
  const pergunta = usePergunta(null)
  const [nivel, setNivel] = useState<Nivel>(inicial)
  return (
    <section className="parte-da-pesquisa" aria-label="Resposta com fontes">
      <h2>Resposta com fontes</h2>
      <div>
        <button type="button" className="principal" disabled={pergunta.fase.fase === 'enviando'} aria-busy={pergunta.fase.fase === 'enviando'} onClick={() => pergunta.enviar(q)}>
          Responder com a IA
        </button>
        <p className="aviso-da-cobranca">{avisos.pergunta}</p>
        {pergunta.fase.fase === 'pronta' && (
          <Escolha<Nivel>
            rotulo="Nível"
            opcoes={[['curioso', 'Curioso'], ['estudante', 'Estudante']]}
            valor={nivel}
            aoEscolher={setNivel}
          />
        )}
        <div className="resultado-da-pergunta" aria-live="polite">
          <Andamento pergunta={pergunta} nivel={nivel} conectar={conectar} />
        </div>
      </div>
    </section>
  )
}

function Videos({ q, vez, escolhas }: { q: string; vez: number; escolhas: Escolhas }) {
  const parte = useParte<Video, ErroDeVideo>('videos', q, vez)
  return (
    <Secao nome="Vídeos">
      {parte === null ? (
        <>
          <p className="so-leitor">Buscando vídeos…</p>
          <Esqueleto quantos={DE_CADA_BUSCA} forma="video" />
        </>
      ) : 'erro' in parte ? (
        <p>{FALHA_DOS_VIDEOS[parte.erro] ?? FALHA_DOS_VIDEOS.indisponivel}</p>
      ) : parte.itens.length === 0 ? (
        <p>Nenhum vídeo encontrado.</p>
      ) : (
        <ul className="achados-de-video">
          {parte.itens.map((v) => (
            <CartaoDoAchado key={v.videoId} video={v} nivel={escolhas.nivel} momento={escolhas.momento} />
          ))}
        </ul>
      )}
    </Secao>
  )
}

/** O nível e o momento escolhidos no Início acompanham a pesquisa; os de sempre não vão no endereço. */
export function enderecoDaPesquisa(q: string, { nivel, momento }: Escolhas): string {
  const busca = new URLSearchParams(q ? { q } : {})
  if (nivel !== 'curioso') busca.set('nivel', nivel)
  if (momento !== 'ao-vivo') busca.set('momento', momento)
  return `/pesquisar?${busca}`
}

export function Pesquisar({ busca }: { busca: string }) {
  const vindo = new URLSearchParams(busca)
  const q = (vindo.get('q') ?? '').trim().slice(0, 300)
  const escolhas: Escolhas = {
    nivel: vindo.get('nivel') === 'estudante' ? 'estudante' : 'curioso',
    momento: vindo.get('momento') === 'no-final' ? 'no-final' : 'ao-vivo',
  }
  const ajuda = avisoInteiro(q)
  const [texto, setTexto] = useState(q)
  const [erro, setErro] = useState<ReactNode>(null)
  /** Sobe quando a mesma busca é pedida de novo. */
  const [vez, setVez] = useState(0)
  useEffect(() => setTexto(q), [q])

  // Só Enter ou o botão buscam: cada busca de vídeos gasta uma das do dia.
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const entrada = lerEntrada(texto)
    if (entrada.tipo === 'link-invalido') return setErro('Este link não é de um vídeo do YouTube.')
    if (entrada.tipo === 'video') return navegar(enderecoDePreparo(entrada.videoId, { ...escolhas, t: extrairTempo(texto) }))
    const nova = entrada.texto.slice(0, 300)
    if (!nova) return setErro('Escreva um assunto ou cole um link.')
    if (nova === q) setVez((v) => v + 1)
    else navegar(enderecoDaPesquisa(nova, escolhas))
  }

  return (
    <div className="tela entrada pesquisa">
      <Cabecalho />
      <main>
        <h1 className="surge">
          O que você quer <em>aprender?</em>
        </h1>
        <AvisoDeEmergencia pergunta={q} />
        <form className="campo-da-pesquisa" role="search" onSubmit={enviar}>
          <input type="search" aria-label="Assunto ou dúvida" value={texto} maxLength={300} onChange={(e) => {
              setTexto(e.target.value)
              setErro(null)
            }}
          />
          <button type="submit" className="principal">
            Pesquisar
          </button>
        </form>
        <LinhaDeAjuda />
        <div aria-live="polite">{erro && <p className="erro-do-campo">{erro}</p>}</div>
        {q && (
          // A chave descarta as respostas da pergunta anterior.
          <div className="partes-da-pesquisa" key={q}>
            {/* Com o aviso inteiro, nada é sugerido; pedido de método não tem resposta. */}
            {!ajuda && <NoSeuHub q={q} vez={vez} nivel={escolhas.nivel} />}
            {!ajuda && <Videos q={q} vez={vez} escolhas={escolhas} />}
            {!pedeMetodo(q) && (
              <ComFontes q={q} inicial={escolhas.nivel} conectar={`/conectar?voltar=${encodeURIComponent(enderecoDaPesquisa(q, escolhas))}`} />
            )}
            {!ajuda && <Artigos texto={q} vez={vez} />}
          </div>
        )}
        <footer>
          <p>{RODAPE_GERAL}</p>
        </footer>
      </main>
    </div>
  )
}
