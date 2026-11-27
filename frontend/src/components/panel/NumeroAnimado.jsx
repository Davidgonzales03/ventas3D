import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { useEffect } from 'react'

/** Número que sube desde el valor anterior hasta el nuevo. `formato` convierte el número en texto. */
export default function NumeroAnimado({ valor, formato = (v) => Math.round(v).toLocaleString('es-BO'), className = '' }) {
  const actual = useMotionValue(0)
  const texto = useTransform(actual, formato)
  useEffect(() => {
    const control = animate(actual, Number(valor) || 0, { duration: 1.2, ease: [0.16, 1, 0.3, 1] })
    return () => control.stop()
  }, [valor, actual])
  return <motion.span className={`tabular-nums ${className}`}>{texto}</motion.span>
}
