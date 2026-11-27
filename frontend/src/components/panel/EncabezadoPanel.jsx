import { motion } from 'motion/react'

/** Título de cada sección del panel, con su descripción y los botones de acción a la derecha. */
export default function EncabezadoPanel({ titulo, texto, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <motion.h1 initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="text-2xl uppercase sm:text-3xl">
          {titulo}
        </motion.h1>
        {texto && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }} className="mt-1 text-sm text-texto-suave">{texto}</motion.p>}
        <motion.span aria-hidden initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.2, duration: 0.6 }} className="mt-3 block h-0.5 w-16 origin-left bg-rojo-500 shadow-brillo" />
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}
