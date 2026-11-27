import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { useEffect } from 'react'

/** Hoja que entra desde la derecha (formularios y detalles del panel). Se cierra con Esc, la X o tocando fuera. */
export default function PanelLateral({ abierto, alCerrar, titulo, subtitulo, children, pie, ancho = 'max-w-xl' }) {
  useEffect(() => {
    if (!abierto) return undefined
    const alTeclear = (e) => e.key === 'Escape' && alCerrar()
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [abierto, alCerrar])

  return (
    <AnimatePresence>
      {abierto && (
        <div className="fixed inset-0 z-[70]">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={alCerrar} className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={titulo}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 36 }}
            className={`absolute inset-y-0 right-0 flex w-full ${ancho} flex-col border-l border-rojo-500/30 bg-negro-900 shadow-[-30px_0_60px_-20px_rgb(227_20_28/0.25)]`}
          >
            <header className="flex items-start justify-between gap-4 border-b border-white/5 px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <motion.h2 initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }} className="truncate text-lg uppercase">{titulo}</motion.h2>
                {subtitulo && <p className="mt-0.5 text-sm text-texto-suave">{subtitulo}</p>}
              </div>
              <motion.button whileHover={{ rotate: 90 }} onClick={alCerrar} aria-label="Cerrar" className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-white/10"><X className="size-5" /></motion.button>
            </header>
            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
            {pie && <footer className="flex flex-wrap justify-end gap-3 border-t border-white/5 px-5 py-4 sm:px-6">{pie}</footer>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  )
}
