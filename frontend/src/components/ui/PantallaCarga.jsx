import { motion } from 'motion/react'

import emblema from '@/assets/marca/emblema.webp'

export default function PantallaCarga({ texto = 'Cargando' }) {
  return (
    <div role="status" className="fixed inset-0 z-[80] grid place-items-center bg-negro-950">
      <div className="flex flex-col items-center gap-6">
        <motion.img
          src={emblema}
          alt=""
          className="h-16 w-auto drop-shadow-[0_0_24px_rgb(227_20_28/0.6)]"
          animate={{ scale: [1, 1.08, 1], rotate: [0, -4, 0] }}
          transition={{ duration: 1.2, repeat: Infinity }}
        />
        <div className="h-0.5 w-40 overflow-hidden bg-white/10">
          <div className="h-full w-1/2 animate-barrido bg-rojo-500" />
        </div>
        <p className="font-display text-xs uppercase tracking-[0.3em] text-texto-tenue">{texto}</p>
      </div>
    </div>
  )
}
