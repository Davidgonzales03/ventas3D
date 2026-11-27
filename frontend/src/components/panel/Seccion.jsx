import { motion } from 'motion/react'

/** Bloque con título de las páginas de detalle del panel. */
export default function Seccion({ titulo, acciones, children, className = '', retraso = 0 }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: retraso, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className={`border border-white/5 bg-negro-850 p-5 ${className}`}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xs font-bold uppercase tracking-[0.2em] text-texto-suave">{titulo}</h2>
        {acciones}
      </div>
      {children}
    </motion.section>
  )
}
