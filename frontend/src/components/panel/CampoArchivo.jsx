import { AnimatePresence, motion } from 'motion/react'
import { FileCheck2, ImageUp, X } from 'lucide-react'
import { useEffect, useId, useState } from 'react'

/**
 * Elegir un archivo arrastrándolo o con clic. Muestra la vista previa si es imagen.
 * `actualUrl`: el archivo que ya está guardado (se muestra mientras no se elija otro).
 */
export default function CampoArchivo({ etiqueta, aceptar = 'image/jpeg,image/png,image/webp', maxMb = 5, archivo, alElegir, actualUrl, ayuda, alto = 'h-36' }) {
  const id = useId()
  const [arrastrando, setArrastrando] = useState(false)
  const [error, setError] = useState('')
  const [vista, setVista] = useState(null)

  useEffect(() => () => vista && URL.revokeObjectURL(vista), [vista])

  function elegir(nuevo) {
    if (!nuevo) return
    if (nuevo.size > maxMb * 1024 * 1024) {
      setError(`El archivo pesa más de ${maxMb} MB.`)
      return
    }
    setError('')
    setVista(nuevo.type.startsWith('image/') ? URL.createObjectURL(nuevo) : null)
    alElegir(nuevo)
  }

  function quitar() {
    setVista(null)
    alElegir(null)
  }

  const imagen = vista ?? (!archivo && actualUrl && /\.(jpe?g|png|webp|gif)$/i.test(actualUrl) ? actualUrl : null)

  return (
    <div>
      {etiqueta && <p className="mb-1.5 text-xs uppercase tracking-widest text-texto-tenue">{etiqueta}</p>}
      <motion.label
        htmlFor={id}
        onDragOver={(e) => { e.preventDefault(); setArrastrando(true) }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastrando(false); elegir(e.dataTransfer.files[0]) }}
        animate={{ scale: arrastrando ? 1.02 : 1 }}
        className={`relative flex ${alto} cursor-pointer items-center justify-center overflow-hidden border border-dashed transition-colors ${arrastrando ? 'border-rojo-500 bg-rojo-500/10' : 'border-white/15 bg-negro-950 hover:border-rojo-500/60'}`}
      >
        <input id={id} type="file" accept={aceptar} className="sr-only" onChange={(e) => { elegir(e.target.files[0]); e.target.value = '' }} />
        <AnimatePresence mode="wait">
          {imagen ? (
            <motion.img key={imagen} src={imagen} alt="" initial={{ opacity: 0, scale: 1.1 }} animate={{ opacity: 1, scale: 1 }} className="size-full object-contain" />
          ) : archivo || actualUrl ? (
            <motion.span key="archivo" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex max-w-full items-center gap-2 px-4 text-sm">
              <FileCheck2 className="size-5 shrink-0 text-emerald-300" /> <span className="truncate">{archivo?.name ?? actualUrl.split('/').pop()}</span>
            </motion.span>
          ) : (
            <motion.span key="vacio" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center gap-2 px-4 text-center text-sm text-texto-suave">
              <motion.span animate={{ y: [0, -4, 0] }} transition={{ duration: 2, repeat: Infinity }}><ImageUp className="size-7 text-rojo-400" /></motion.span>
              Arrastra el archivo o haz clic para elegirlo
            </motion.span>
          )}
        </AnimatePresence>
        {archivo && (
          <button type="button" onClick={(e) => { e.preventDefault(); quitar() }} aria-label="Quitar archivo" className="absolute top-2 right-2 grid size-7 cursor-pointer place-items-center rounded-full bg-black/70 hover:bg-rojo-500"><X className="size-4" /></button>
        )}
      </motion.label>
      {(error || ayuda) && <p className={`mt-1 text-xs ${error ? 'text-rojo-300' : 'text-texto-tenue'}`}>{error || ayuda}</p>}
    </div>
  )
}
