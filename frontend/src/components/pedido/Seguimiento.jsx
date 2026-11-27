import { motion } from 'motion/react'
import { Check } from 'lucide-react'

import { fechaHora } from '@/utilidades/estados'

/** Línea de tiempo del pedido (los pasos vienen calculados por el backend). */
export default function Seguimiento({ pasos }) {
  const completados = pasos.filter((p) => p.completado).length
  const progreso = pasos.length > 1 ? (Math.max(completados - 1, 0) / (pasos.length - 1)) * 100 : 0
  return (
    <ol className="relative space-y-6 pl-12">
      <span aria-hidden className="absolute top-5 bottom-5 left-[19px] w-0.5 bg-white/10" />
      <motion.span
        aria-hidden
        className="absolute top-5 left-[19px] w-0.5 bg-rojo-500 shadow-brillo"
        initial={{ height: 0 }}
        animate={{ height: `calc((100% - 40px) * ${progreso / 100})` }}
        transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
      />
      {pasos.map((paso, i) => {
        const actual = paso.completado && (i === pasos.length - 1 || !pasos[i + 1].completado)
        return (
          <motion.li key={paso.clave} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.12 }} className="relative">
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.25 + i * 0.12, type: 'spring', stiffness: 500, damping: 18 }}
              className={`absolute top-0 -left-12 grid size-10 place-items-center rounded-full border-2 ${
                paso.completado ? 'border-rojo-500 bg-rojo-500 text-white shadow-brillo' : 'border-white/15 bg-negro-900 text-texto-tenue'
              }`}
            >
              {paso.completado ? <Check className="size-5" /> : <span className="text-xs font-bold">{i + 1}</span>}
              {actual && <span className="absolute inset-0 animate-ping rounded-full border-2 border-rojo-500" />}
            </motion.span>
            <p className={`pt-1.5 font-display text-sm font-bold uppercase ${paso.completado ? 'text-white' : 'text-texto-tenue'}`}>{paso.titulo}</p>
            {paso.fecha && <p className="text-xs text-texto-tenue">{fechaHora(paso.fecha)}</p>}
          </motion.li>
        )
      })}
    </ol>
  )
}
