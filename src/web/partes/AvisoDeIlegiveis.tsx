export function AvisoDeIlegiveis({ quantas }: { quantas: number }) {
  if (quantas === 0) return null
  return (
    <p className="erro-do-campo">
      {quantas === 1 ? '1 aula guardada neste navegador não pôde ser lida' : `${quantas} aulas guardadas neste navegador não puderam ser lidas`}
      . Nada foi apagado. Preparar o vídeo de novo usa a sua conta de IA outra vez.
    </p>
  )
}
