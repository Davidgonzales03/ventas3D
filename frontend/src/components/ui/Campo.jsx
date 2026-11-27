import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Eye, EyeOff } from 'lucide-react'
import { useId, useState } from 'react'

/**
 * Campo con etiqueta flotante, ícono, línea roja animada al enfocar y error que aparece deslizando.
 * tipo="password" agrega el botón para mostrar u ocultar.
 */
export default function Campo({ etiqueta, icono: Icono, error, tipo = 'text', value, className = '', ayuda, ...props }) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const esPassword = tipo === 'password'
  const conValor = value !== undefined && value !== ''

  return (
    <div className={className}>
      <motion.div
        animate={error ? { x: [0, -6, 6, -3, 3, 0] } : { x: 0 }}
        transition={{ duration: 0.4 }}
        className={`group relative flex items-center border bg-negro-900/80 transition-colors duration-300 focus-within:bg-negro-850 ${
          error ? 'border-rojo-500/70' : 'border-white/10 hover:border-white/25 focus-within:border-rojo-500/60'
        }`}
      >
        {Icono && <Icono className="ml-4 size-5 shrink-0 text-texto-tenue transition-colors group-focus-within:text-rojo-400" />}
        <div className="relative flex-1">
          <input
            id={id}
            type={esPassword && !visible ? 'password' : esPassword ? 'text' : tipo}
            value={value}
            placeholder=" "
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${id}-error` : undefined}
            className="peer h-14 w-full bg-transparent px-4 pt-4 text-sm text-white outline-none placeholder:text-transparent"
            {...props}
          />
          <label
            htmlFor={id}
            className={`pointer-events-none absolute left-4 transition-all duration-200 ${
              conValor ? 'top-2 text-[10px] tracking-widest uppercase' : 'top-1/2 -translate-y-1/2 text-sm'
            } text-texto-tenue peer-focus:top-2 peer-focus:translate-y-0 peer-focus:text-[10px] peer-focus:tracking-widest peer-focus:text-rojo-400 peer-focus:uppercase`}
          >
            {etiqueta}
          </label>
        </div>
        {esPassword && (
          <motion.button
            type="button"
            onClick={() => setVisible((v) => !v)}
            whileTap={{ scale: 0.8, rotate: -10 }}
            aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            className="mr-2 grid size-10 cursor-pointer place-items-center text-texto-tenue transition-colors hover:text-white"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={visible ? 'si' : 'no'} initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.5 }} transition={{ duration: 0.15 }}>
                {visible ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
              </motion.span>
            </AnimatePresence>
          </motion.button>
        )}
        {/* Línea roja que crece desde el centro al enfocar */}
        <span aria-hidden className="absolute inset-x-0 -bottom-px mx-auto h-0.5 w-0 bg-rojo-500 shadow-brillo transition-all duration-500 group-focus-within:w-full" />
      </motion.div>
      <AnimatePresence initial={false}>
        {error ? (
          <motion.p
            id={`${id}-error`}
            role="alert"
            initial={{ opacity: 0, height: 0, y: -4 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-1.5 overflow-hidden pt-1.5 text-xs text-rojo-300"
          >
            <AlertCircle className="size-3.5 shrink-0" /> {error}
          </motion.p>
        ) : (
          ayuda && <p className="pt-1.5 text-xs text-texto-tenue">{ayuda}</p>
        )}
      </AnimatePresence>
    </div>
  )
}
