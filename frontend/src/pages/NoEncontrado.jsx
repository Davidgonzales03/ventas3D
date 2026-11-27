import { motion } from 'motion/react'
import { Home } from 'lucide-react'

import Boton from '@/components/ui/Boton'

export default function NoEncontrado() {
  return (
    <section className="fondo-cuadricula contenedor flex min-h-[80svh] flex-col items-center justify-center pt-24 text-center">
      <div className="relative">
        {/* Efecto "glitch": dos copias desplazadas que tiemblan */}
        <motion.span aria-hidden className="absolute inset-0 font-display text-[28vw] leading-none font-black text-rojo-500 sm:text-[12rem]" animate={{ x: [0, -4, 3, 0], opacity: [0.7, 0.4, 0.7] }} transition={{ duration: 0.4, repeat: Infinity, repeatDelay: 2 }}>404</motion.span>
        <motion.span aria-hidden className="absolute inset-0 font-display text-[28vw] leading-none font-black text-cyan-400/40 sm:text-[12rem]" animate={{ x: [0, 4, -3, 0] }} transition={{ duration: 0.4, repeat: Infinity, repeatDelay: 2 }}>404</motion.span>
        <h1 className="relative font-display text-[28vw] leading-none font-black sm:text-[12rem]">404</h1>
      </div>
      <p className="mt-4 font-display text-xl font-bold uppercase">Esta página no existe</p>
      <p className="mt-2 text-texto-suave">Puede que el enlace esté mal escrito o que el producto ya no esté disponible.</p>
      <Boton to="/" className="mt-8"><Home className="size-4" /> Ir al inicio</Boton>
    </section>
  )
}
