import { AnimatePresence, motion } from 'motion/react'
import { ShieldAlert } from 'lucide-react'

/** Error general del formulario (p. ej. credenciales incorrectas o mensaje del backend). */
export default function AvisoError({ mensaje }) {
  return (
    <AnimatePresence initial={false}>
      {mensaje && (
        <motion.div
          role="alert"
          initial={{ opacity: 0, height: 0, scale: 0.95 }}
          animate={{ opacity: 1, height: 'auto', scale: 1 }}
          exit={{ opacity: 0, height: 0 }}
          className="overflow-hidden"
        >
          <div className="mb-5 flex items-start gap-3 border-l-4 border-rojo-500 bg-rojo-900/30 p-4 text-sm text-rojo-300">
            <ShieldAlert className="mt-0.5 size-5 shrink-0" />
            <span>{mensaje}</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
