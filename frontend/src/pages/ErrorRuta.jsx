import { motion } from 'motion/react'
import { RefreshCw, TriangleAlert } from 'lucide-react'
import { useRouteError } from 'react-router'

import emblema from '@/assets/marca/emblema.webp'

/**
 * Error inesperado al mostrar una página. El caso típico: se publicó una versión nueva y esta pestaña
 * pide un archivo de la versión anterior que ya no existe; recargar lo soluciona.
 */
export default function ErrorRuta() {
  const error = useRouteError()
  const versionNueva = /dynamically imported module|Importing a module script failed|Failed to fetch/i.test(String(error?.message ?? error))
  if (!versionNueva) console.error(error)

  return (
    <main className="fondo-cuadricula grid min-h-dvh place-items-center bg-negro-950 px-4 text-center">
      <div className="max-w-md">
        <motion.img src={emblema} alt="" initial={{ scale: 0.6, rotate: -12, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 14 }} className="mx-auto h-20 w-auto drop-shadow-[0_0_24px_rgb(227_20_28/0.6)]" />
        <h1 className="mt-6 flex items-center justify-center gap-2 text-2xl uppercase"><TriangleAlert className="size-6 text-rojo-400" /> {versionNueva ? 'Hay una versión nueva' : 'Algo salió mal'}</h1>
        <p className="mt-3 text-texto-suave">
          {versionNueva ? 'Actualizamos la tienda mientras navegabas. Recarga la página para ver la última versión.' : 'Ocurrió un error inesperado al mostrar esta página. Recarga e inténtalo de nuevo.'}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button onClick={() => window.location.reload()} className="corte-diagonal flex h-11 cursor-pointer items-center gap-2 bg-rojo-500 px-6 font-display text-sm font-bold uppercase tracking-wider shadow-brillo hover:bg-rojo-400">
            <RefreshCw className="size-4" /> Recargar
          </button>
          <a href="/" className="flex h-11 items-center border border-white/20 px-6 font-display text-sm font-bold uppercase tracking-wider hover:border-rojo-500">Ir al inicio</a>
        </div>
      </div>
    </main>
  )
}
