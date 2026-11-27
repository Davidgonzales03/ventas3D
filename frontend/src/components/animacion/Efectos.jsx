import { motion, useMotionValue, useScroll, useSpring } from 'motion/react'
import { useEffect, useState } from 'react'

const puedeMostrarBrillo = () =>
  window.matchMedia('(pointer: fine)').matches && !window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Barra roja superior que indica cuánto se ha recorrido la página. */
export function BarraProgreso() {
  const { scrollYProgress } = useScroll()
  const escala = useSpring(scrollYProgress, { stiffness: 140, damping: 30 })
  return (
    <motion.div
      aria-hidden
      className="fixed inset-x-0 top-0 z-[70] h-0.5 origin-left bg-gradient-to-r from-rojo-700 via-rojo-500 to-rojo-300"
      style={{ scaleX: escala }}
    />
  )
}

/** Resplandor rojo que sigue al cursor (solo con mouse; en táctil no se muestra). */
export function BrilloCursor() {
  const x = useMotionValue(-500)
  const y = useMotionValue(-500)
  const suaveX = useSpring(x, { stiffness: 120, damping: 20 })
  const suaveY = useSpring(y, { stiffness: 120, damping: 20 })
  const [activo] = useState(puedeMostrarBrillo)

  useEffect(() => {
    if (!activo) return undefined
    const mover = (evento) => {
      x.set(evento.clientX - 300)
      y.set(evento.clientY - 300)
    }
    window.addEventListener('pointermove', mover, { passive: true })
    return () => window.removeEventListener('pointermove', mover)
  }, [activo, x, y])

  if (!activo) return null
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none fixed top-0 left-0 z-0 size-[600px] rounded-full bg-[radial-gradient(circle,rgb(227_20_28/0.10),transparent_65%)]"
      style={{ x: suaveX, y: suaveY }}
    />
  )
}
