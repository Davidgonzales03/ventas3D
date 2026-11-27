import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'

function restante(fecha) {
  // fecha = 'YYYY-MM-DD' (lanzamiento a las 00:00 hora local)
  const ms = Math.max(0, new Date(`${fecha}T00:00:00`).getTime() - Date.now())
  return {
    dias: Math.floor(ms / 86400000),
    horas: Math.floor(ms / 3600000) % 24,
    minutos: Math.floor(ms / 60000) % 60,
    segundos: Math.floor(ms / 1000) % 60,
  }
}

function Digito({ valor, etiqueta, compacto }) {
  const texto = String(valor).padStart(2, '0')
  return (
    <div className="flex flex-col items-center">
      <div className={`relative overflow-hidden border border-white/10 bg-negro-950 font-display font-black tabular-nums ${compacto ? 'h-9 w-11 text-lg' : 'h-14 w-16 text-3xl sm:h-16 sm:w-20 sm:text-4xl'}`}>
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={texto}
            initial={{ y: '-100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 grid place-items-center"
          >
            {texto}
          </motion.span>
        </AnimatePresence>
        <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-black/60" />
      </div>
      <span className="mt-1 text-[10px] uppercase tracking-widest text-texto-tenue">{etiqueta}</span>
    </div>
  )
}

/** Cuenta regresiva hasta la fecha de lanzamiento de una preventa. */
export default function CuentaRegresiva({ fecha, compacto = false }) {
  const [tiempo, setTiempo] = useState(() => restante(fecha))
  useEffect(() => {
    const temporizador = setInterval(() => setTiempo(restante(fecha)), 1000)
    return () => clearInterval(temporizador)
  }, [fecha])

  return (
    <div role="timer" aria-label={`Faltan ${tiempo.dias} días para el lanzamiento`} className={`flex ${compacto ? 'gap-1.5' : 'gap-2 sm:gap-3'}`}>
      <Digito valor={tiempo.dias} etiqueta="días" compacto={compacto} />
      <Digito valor={tiempo.horas} etiqueta="horas" compacto={compacto} />
      <Digito valor={tiempo.minutos} etiqueta="min" compacto={compacto} />
      <Digito valor={tiempo.segundos} etiqueta="seg" compacto={compacto} />
    </div>
  )
}
