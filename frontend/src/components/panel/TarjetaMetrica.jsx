import { motion } from 'motion/react'
import { TrendingDown, TrendingUp } from 'lucide-react'

import NumeroAnimado from './NumeroAnimado'

/** Indicador grande del dashboard: valor animado, variación contra el período anterior y brillo al pasar el cursor. */
export default function TarjetaMetrica({ titulo, valor, formato, icono: Icono, variacion, pie, indice = 0 }) {
  const cambio = variacion === null || variacion === undefined ? null : Number(variacion)
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: indice * 0.08, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -4 }}
      className="group corte-diagonal relative overflow-hidden border border-white/5 bg-negro-850 p-4 sm:p-5 transition-colors hover:border-rojo-500/40"
    >
      <span aria-hidden className="absolute -top-12 -right-12 size-32 rounded-full bg-rojo-500/0 blur-2xl transition-colors duration-500 group-hover:bg-rojo-500/25" />
      <div className="relative flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-widest text-texto-tenue">{titulo}</p>
        {Icono && <span className="hidden size-10 place-items-center border sm:grid border-rojo-500/30 bg-rojo-500/10 text-rojo-400 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6"><Icono className="size-5" /></span>}
      </div>
      <p className="relative mt-3 truncate font-display text-xl font-black sm:text-2xl 2xl:text-3xl">
        <NumeroAnimado valor={valor} formato={formato} />
      </p>
      <div className="relative mt-2 flex flex-wrap items-center gap-x-2 text-xs">
        {cambio !== null && (
          <span className={`flex items-center gap-1 font-bold ${cambio >= 0 ? 'text-emerald-300' : 'text-rojo-300'}`}>
            {cambio >= 0 ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
            {cambio >= 0 ? '+' : ''}{cambio.toLocaleString('es-BO', { maximumFractionDigits: 1 })}%
          </span>
        )}
        {pie && <span className="text-texto-tenue">{pie}</span>}
      </div>
    </motion.div>
  )
}
