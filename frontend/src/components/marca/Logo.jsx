import { motion } from 'motion/react'
import { Link } from 'react-router'

import emblema from '@/assets/marca/emblema.webp'

/** Emblema + nombre. El texto se dibuja en HTML para que "EMSER" se lea sobre fondo oscuro. */
export default function Logo({ className = '', compacto = false }) {
  return (
    <Link to="/" aria-label="EMSERTEC, ir al inicio" className={`group flex items-center gap-2.5 ${className}`}>
      <motion.img
        src={emblema}
        alt=""
        width={256}
        height={184}
        className="h-9 w-auto drop-shadow-[0_0_12px_rgb(227_20_28/0.45)] sm:h-11"
        whileHover={{ rotate: -6, scale: 1.08 }}
        transition={{ type: 'spring', stiffness: 400, damping: 15 }}
      />
      {!compacto && (
        <span className="font-display text-lg font-black tracking-[0.12em] sm:text-xl">
          <span className="text-white transition-colors group-hover:text-rojo-300">EMSER</span>
          <span className="text-rojo-500">TEC</span>
        </span>
      )}
    </Link>
  )
}
