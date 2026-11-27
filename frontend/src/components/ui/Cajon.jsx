import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { useEffect } from 'react'

import { detenerScroll } from '@/hooks/useScrollSuave'

/** Panel inferior para celular (bottom sheet): se cierra con la X, tocando fuera o arrastrando hacia abajo. */
export default function Cajon({ abierto, alCerrar, titulo, children, pie }) {
  useEffect(() => {
    detenerScroll(abierto)
    return () => detenerScroll(false)
  }, [abierto])

  return (
    <AnimatePresence>
      {abierto && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={alCerrar} className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm" />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={titulo}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => (info.offset.y > 120 || info.velocity.y > 600) && alCerrar()}
            className="fixed inset-x-0 bottom-0 z-[61] flex max-h-[88dvh] flex-col rounded-t-2xl border-t border-rojo-500/40 bg-negro-900"
          >
            <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-white/20" />
            <div className="flex items-center justify-between px-5 py-3">
              <h2 className="font-display text-lg uppercase">{titulo}</h2>
              <button onClick={alCerrar} aria-label="Cerrar" className="grid size-9 cursor-pointer place-items-center rounded-full hover:bg-white/10"><X className="size-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-4" data-lenis-prevent>{children}</div>
            {pie && <div className="border-t border-white/10 p-4">{pie}</div>}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
