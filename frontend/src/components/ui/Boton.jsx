import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { Link } from 'react-router'

const MotionLink = motion.create(Link)

const VARIANTES = {
  primario: 'bg-rojo-500 text-white shadow-brillo hover:bg-rojo-400 hover:shadow-brillo-fuerte',
  contorno: 'border border-white/25 text-white hover:border-rojo-500 hover:text-rojo-300',
  oscuro: 'bg-negro-800 text-white hover:bg-negro-700',
  fantasma: 'text-texto-suave hover:bg-white/5 hover:text-white',
}

const TAMANOS = {
  sm: 'h-9 px-4 text-xs',
  md: 'h-11 px-6 text-sm',
  lg: 'h-14 px-8 text-base',
}

/**
 * Botón de la marca: onda al presionar, destello al pasar el cursor y rebote.
 * Con `to` se comporta como enlace del router.
 */
export default function Boton({
  to,
  variante = 'primario',
  tamano = 'md',
  className = '',
  children,
  onPointerDown,
  disabled: deshabilitado,
  cargando = false,
  ...props
}) {
  const [ondas, setOndas] = useState([])
  const Componente = to ? MotionLink : motion.button
  const disabled = deshabilitado || cargando

  function crearOnda(evento) {
    const caja = evento.currentTarget.getBoundingClientRect()
    const onda = { id: crypto.randomUUID(), x: evento.clientX - caja.left, y: evento.clientY - caja.top }
    setOndas((actuales) => [...actuales, onda])
    onPointerDown?.(evento)
  }

  return (
    <Componente
      to={to}
      disabled={disabled}
      aria-busy={cargando || undefined}
      onPointerDown={crearOnda}
      whileHover={disabled ? undefined : { y: -2 }}
      whileTap={disabled ? undefined : { scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 500, damping: 22 }}
      className={`group corte-diagonal relative inline-flex cursor-pointer items-center justify-center gap-2 overflow-hidden font-display font-bold uppercase tracking-wider transition-[background-color,box-shadow,border-color,color] duration-300 disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTES[variante]} ${TAMANOS[tamano]} ${className}`}
      {...props}
    >
      {/* Destello que cruza el botón */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/30 to-transparent opacity-0 transition-all duration-700 group-hover:left-[120%] group-hover:opacity-100"
      />
      <span className={`relative z-10 flex items-center gap-2 transition-opacity ${cargando ? 'opacity-0' : ''}`}>{children}</span>
      {cargando && (
        <span aria-label="Cargando" className="absolute inset-0 z-10 grid place-items-center">
          <motion.span className="size-5 rounded-full border-2 border-white/30 border-t-white" animate={{ rotate: 360 }} transition={{ duration: 0.7, repeat: Infinity, ease: 'linear' }} />
        </span>
      )}
      <AnimatePresence>
        {ondas.map((onda) => (
          <motion.span
            key={onda.id}
            aria-hidden
            className="pointer-events-none absolute size-8 rounded-full bg-white/40"
            style={{ left: onda.x - 16, top: onda.y - 16 }}
            initial={{ scale: 0, opacity: 0.6 }}
            animate={{ scale: 12, opacity: 0 }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
            onAnimationComplete={() => setOndas((actuales) => actuales.filter((o) => o.id !== onda.id))}
          />
        ))}
      </AnimatePresence>
    </Componente>
  )
}
