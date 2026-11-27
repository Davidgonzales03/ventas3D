import { AnimatePresence, motion } from 'motion/react'

/** Ventana de confirmación centrada, con fondo oscurecido. */
export default function Dialogo({ abierto, alCerrar, titulo, children, acciones }) {
  return (
    <AnimatePresence>
      {abierto && (
        <div className="fixed inset-0 z-[80] grid place-items-center p-4">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={alCerrar} className="absolute inset-0 bg-black/75 backdrop-blur-sm" />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={titulo}
            initial={{ opacity: 0, scale: 0.85, y: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className="corte-diagonal relative w-full max-w-md border border-rojo-500/40 bg-negro-900 p-6"
          >
            <h2 className="text-xl uppercase">{titulo}</h2>
            <div className="mt-3 text-sm text-texto-suave">{children}</div>
            <div className="mt-6 flex flex-wrap justify-end gap-3">{acciones}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
