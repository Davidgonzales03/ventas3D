import { motion } from 'motion/react'

/** Etiqueta de estado. `estado` = { texto, color } de utilidades/estados.js */
export default function Insignia({ estado, pulso = false, className = '' }) {
  if (!estado) return null
  return (
    <motion.span
      key={estado.texto}
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 500, damping: 22 }}
      className={`inline-flex items-center gap-1.5 border px-2.5 py-1 font-display text-[10px] font-black uppercase tracking-widest whitespace-nowrap ${estado.color} ${className}`}
    >
      {pulso && <span className="size-1.5 animate-pulse rounded-full bg-current" />}
      {estado.texto}
    </motion.span>
  )
}
