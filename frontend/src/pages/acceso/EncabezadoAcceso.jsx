import { motion } from 'motion/react'

import { TituloAnimado } from '@/components/animacion/Aparecer'

export default function EncabezadoAcceso({ etiqueta, titulo, texto }) {
  return (
    <div className="mb-8">
      <motion.span
        initial={{ opacity: 0, letterSpacing: '0.6em' }}
        animate={{ opacity: 1, letterSpacing: '0.3em' }}
        transition={{ duration: 0.8 }}
        className="font-display text-xs font-bold uppercase text-rojo-400"
      >
        {etiqueta}
      </motion.span>
      <h1 className="mt-2 text-3xl uppercase sm:text-4xl">
        <TituloAnimado texto={titulo} />
      </h1>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="mt-2 text-sm text-texto-suave">
        {texto}
      </motion.p>
    </div>
  )
}
