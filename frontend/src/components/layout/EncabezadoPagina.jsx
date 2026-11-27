import { motion } from 'motion/react'

import { TituloAnimado } from '@/components/animacion/Aparecer'

/** Cabecera de las páginas internas de la tienda: banda oscura con luz roja y título animado. */
export default function EncabezadoPagina({ etiqueta, titulo, texto, children }) {
  return (
    <section className="fondo-cuadricula relative overflow-hidden border-b border-white/5 bg-negro-900 pt-28 pb-10 sm:pt-32 sm:pb-14">
      <motion.div aria-hidden className="absolute -top-32 right-0 size-[420px] rounded-full bg-rojo-600/20 blur-[120px]" animate={{ x: [0, -40, 0] }} transition={{ duration: 10, repeat: Infinity }} />
      <div className="contenedor relative">
        <motion.span initial={{ opacity: 0, letterSpacing: '0.6em' }} animate={{ opacity: 1, letterSpacing: '0.3em' }} transition={{ duration: 0.8 }} className="font-display text-xs font-bold uppercase text-rojo-400">
          {etiqueta}
        </motion.span>
        <h1 className="mt-2 text-4xl uppercase sm:text-5xl lg:text-6xl"><TituloAnimado texto={titulo} /></h1>
        {texto && (
          <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="mt-3 max-w-2xl text-texto-suave">
            {texto}
          </motion.p>
        )}
        {children}
      </div>
    </section>
  )
}
