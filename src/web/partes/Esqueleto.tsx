// O lugar do que ainda vai chegar, do mesmo tamanho, para a tela não pular. Parado: não chama atenção.
// O aviso por escrito fica com quem o usa, para o leitor de tela.
const VAGO = {
  video: (
    <>
      <span className="esqueleto-capa" />
      <div>
        <span className="esqueleto-titulo" />
        <span className="esqueleto-linha" />
        <span className="esqueleto-acao" />
      </div>
    </>
  ),
  linha: (
    <>
      <span className="esqueleto-linha" />
      <span className="esqueleto-linha" />
      <span className="esqueleto-acao" />
    </>
  ),
}
const CLASSES = {
  video: { lista: 'achados-de-video', item: 'cartao-de-video' },
  linha: { lista: 'achados-de-artigo', item: 'esqueleto-de-artigo' },
}

export function Esqueleto({ quantos, forma }: { quantos: number; forma: 'video' | 'linha' }) {
  return (
    <div className={`esqueletos ${CLASSES[forma].lista}`} aria-hidden="true">
      {Array.from({ length: quantos }, (_, i) => (
        <div key={i} className={CLASSES[forma].item}>
          {VAGO[forma]}
        </div>
      ))}
    </div>
  )
}
