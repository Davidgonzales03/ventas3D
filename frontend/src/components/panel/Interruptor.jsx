import { motion } from 'motion/react'

/** Interruptor encendido/apagado con la perilla deslizándose (resorte). */
export default function Interruptor({ activo, alCambiar, etiqueta, deshabilitado = false, chico = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      disabled={deshabilitado}
      onClick={(e) => { e.stopPropagation(); alCambiar(!activo) }}
      className={`relative shrink-0 cursor-pointer rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${chico ? 'h-5 w-9' : 'h-6 w-11'} ${activo ? 'border-rojo-500 bg-rojo-500 shadow-brillo' : 'border-white/15 bg-negro-700'}`}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 600, damping: 32 }}
        className={`absolute top-0.5 rounded-full bg-white ${chico ? 'size-3.5' : 'size-4.5'} ${activo ? 'right-0.5' : 'left-0.5'}`}
      />
    </button>
  )
}
