import { motion } from 'motion/react'

const SALIDA = [0.16, 1, 0.3, 1]

/** Aparece al entrar en pantalla: sube, se enfoca y gana opacidad. */
export function Aparecer({ children, retraso = 0, y = 32, className = '', como = 'div' }) {
  const Componente = motion[como]
  return (
    <Componente
      className={className}
      initial={{ opacity: 0, y, filter: 'blur(8px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.8, ease: SALIDA, delay: retraso }}
    >
      {children}
    </Componente>
  )
}

/** Contenedor cuyos hijos <ItemEscalonado> aparecen uno tras otro. */
export function Escalonado({ children, className = '', intervalo = 0.08 }) {
  return (
    <motion.div
      className={className}
      initial="oculto"
      whileInView="visible"
      viewport={{ once: true, amount: 0.15 }}
      variants={{ visible: { transition: { staggerChildren: intervalo } } }}
    >
      {children}
    </motion.div>
  )
}

export function ItemEscalonado({ children, className = '' }) {
  return (
    <motion.div
      className={className}
      variants={{
        oculto: { opacity: 0, y: 40, scale: 0.96 },
        visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.7, ease: SALIDA } },
      }}
    >
      {children}
    </motion.div>
  )
}

/** Título que entra palabra por palabra desde abajo (con máscara). */
export function TituloAnimado({ texto, className = '', retraso = 0 }) {
  const palabras = texto.split(' ')
  return (
    <span className={className} aria-label={texto}>
      {palabras.map((palabra, i) => (
        <span key={`${palabra}-${i}`} aria-hidden className="inline-block overflow-hidden pb-1 align-bottom">
          <motion.span
            className="inline-block"
            initial={{ y: '110%', rotate: 4 }}
            animate={{ y: 0, rotate: 0 }}
            transition={{ duration: 0.9, ease: SALIDA, delay: retraso + i * 0.07 }}
          >
            {palabra}
            {i < palabras.length - 1 && ' '}
          </motion.span>
        </span>
      ))}
    </span>
  )
}
