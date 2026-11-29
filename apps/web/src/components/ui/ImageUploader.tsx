import { useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { processImageToWebP } from '@/utils/image-processor'
import { panelSecondary } from './PanelDialog'

export function ImageUploader({ images, onChange, onProcessingChange, maxImages = 3 }: {
  images: string[]
  onChange: (images: string[]) => void
  onProcessingChange?: (processing: boolean) => void
  maxImages?: number
}) {
  const input = useRef<HTMLInputElement>(null)
  const pending = useRef(false)
  const [processing, setProcessing] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')

  async function addFiles(files: FileList) {
    if (!files.length || pending.current || images.length >= maxImages) return
    pending.current = true
    setProcessing(true)
    onProcessingChange?.(true)
    setError('')
    const remaining = maxImages - images.length
    const fileCount = files.length
    const selected = Array.from(files).slice(0, remaining)
    try {
      const results = await Promise.allSettled(selected.map((file) => processImageToWebP(file)))
      const accepted = results.flatMap((result) => result.status === 'fulfilled' ? [result.value.dataUrl] : [])
      if (accepted.length) onChange([...images, ...accepted])
      if (accepted.length !== selected.length) setError('No se pudieron procesar todas las fotos. Probá con JPG, PNG o WebP.')
      else if (fileCount > remaining) setError('Llegaste al máximo de ' + maxImages + ' fotos.')
    } finally {
      pending.current = false
      setProcessing(false)
      onProcessingChange?.(false)
    }
  }

  return <div className="flex flex-1 flex-col gap-3">
    <input ref={input} type="file" multiple hidden accept="image/png,image/jpeg,image/webp,image/heic,.heic,.heif"
      onChange={(event) => {
        if (event.currentTarget.files) void addFiles(event.currentTarget.files)
        event.currentTarget.value = ''
      }} />
    {images.length > 0 && <ul className="grid grid-cols-3 gap-2">
      {images.map((url, index) => <li key={index} className="relative aspect-square overflow-hidden rounded-lg border border-zinc-700 bg-zinc-950">
        <img className="size-full object-cover" src={url} alt={'Foto del producto ' + (index + 1)} />
        {index === 0 && <span className="absolute inset-x-1 bottom-1 rounded bg-zinc-950/90 px-1.5 py-0.5 text-center text-xs text-white">Principal</span>}
        <button type="button" disabled={processing} className="absolute right-1 top-1 grid size-7 place-items-center rounded-md bg-zinc-950/90 text-zinc-100 hover:bg-red-950"
          aria-label={'Quitar foto ' + (index + 1)} onClick={() => onChange(images.filter((_, position) => position !== index))}>
          <X size={15} aria-hidden="true" />
        </button>
      </li>)}
    </ul>}
    {images.length < maxImages && <div
      onDragOver={(event) => { event.preventDefault(); if (!processing) setDragging(true) }}
      onDragLeave={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false)
      }}
      onDrop={(event) => { event.preventDefault(); setDragging(false); void addFiles(event.dataTransfer.files) }}
      className={'flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-4 text-center ' +
        (dragging ? 'border-violet-400 bg-violet-950/60' : 'border-zinc-700 bg-zinc-950/50')}>
      <ImagePlus size={21} aria-hidden="true" className="text-zinc-400" />
      <button type="button" className={panelSecondary} disabled={processing} onClick={() => input.current?.click()}>
        {processing ? 'Procesando…' : 'Subir imagen'}
      </button>
      <p className="text-xs text-zinc-400">O arrastrá las fotos acá. Hasta {maxImages} imágenes.</p>
    </div>}
    {error && <p role="status" className="text-xs text-amber-300">{error}</p>}
  </div>
}
