import { motion } from 'motion/react'

/** Opción grande seleccionable (forma de entrega, método de pago). */
export default function TarjetaOpcion({ activa, deshabilitada, alElegir, icono: Icono, titulo, texto, aviso }) {
  return (
    <motion.button
      type="button"
      onClick={alElegir}
      disabled={deshabilitada}
      whileHover={deshabilitada ? undefined : { y: -4 }}
      whileTap={deshabilitada ? undefined : { scale: 0.97 }}
      aria-pressed={activa}
      className={`corte-diagonal relative flex h-full w-full cursor-pointer flex-col items-start gap-3 border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        activa ? 'border-rojo-500 bg-rojo-500/10 shadow-brillo' : 'border-white/10 bg-negro-900 hover:border-rojo-500/50'
      }`}
    >
      <motion.span animate={activa ? { rotate: [0, -12, 12, 0], scale: 1.1 } : { scale: 1 }} className={`grid size-11 place-items-center ${activa ? 'bg-rojo-500 text-white' : 'bg-negro-700 text-rojo-400'}`}>
        <Icono className="size-5" />
      </motion.span>
      <span>
        <span className="block font-display text-sm font-bold uppercase">{titulo}</span>
        <span className="block text-xs text-texto-suave">{texto}</span>
        {aviso && <span className="mt-1 block text-[11px] text-amber-300">{aviso}</span>}
      </span>
      {activa && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute top-3 right-3 size-2.5 rounded-full bg-rojo-500 shadow-brillo" />}
    </motion.button>
  )
}
