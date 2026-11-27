import { motion } from 'motion/react'
import { CalendarRange } from 'lucide-react'

import { PERIODOS } from '@/panel/periodos'

/** Selector de rango rápido (7 / 30 / 90 días / 12 meses) con la píldora roja que se desliza. */
export default function FiltroPeriodo({ valor, alCambiar, id = 'periodo' }) {
  return (
    <div role="radiogroup" aria-label="Período" className="flex max-w-full items-center gap-1 overflow-x-auto border border-white/10 bg-negro-900 p-1 [scrollbar-width:none]">
      <CalendarRange className="mx-2 hidden size-4 shrink-0 text-texto-tenue sm:block" />
      {PERIODOS.map((p) => (
        <button
          key={p.clave}
          role="radio"
          aria-checked={valor === p.clave}
          onClick={() => alCambiar(p.clave)}
          className="relative shrink-0 cursor-pointer whitespace-nowrap px-3 py-1.5 font-display text-xs font-bold uppercase tracking-wider"
        >
          {valor === p.clave && <motion.span layoutId={`periodo-${id}`} className="absolute inset-0 bg-rojo-500 shadow-brillo" transition={{ type: 'spring', stiffness: 420, damping: 32 }} />}
          <span className={`relative ${valor === p.clave ? 'text-white' : 'text-texto-suave hover:text-white'}`}>{p.texto}</span>
        </button>
      ))}
    </div>
  )
}
