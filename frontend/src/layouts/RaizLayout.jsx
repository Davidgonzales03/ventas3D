import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import { Outlet, useMatches, useNavigation } from 'react-router'

/** Barra roja arriba mientras se descarga la página siguiente (las páginas se cargan por partes). */
function IndicadorNavegacion() {
  const { state } = useNavigation()
  return (
    <AnimatePresence>
      {state === 'loading' && (
        <motion.div
          aria-hidden
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { delay: 0.15 } }}
          className="fixed inset-x-0 top-0 z-[90] h-0.5 overflow-hidden bg-rojo-900"
        >
          <motion.span
            className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-rojo-400 to-transparent shadow-brillo"
            animate={{ left: ['-35%', '100%'] }}
            transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Raíz de todas las rutas: indicador de carga y título de la pestaña (de `handle.titulo` de la ruta). */
export default function RaizLayout() {
  const titulo = useMatches().findLast((m) => m.handle?.titulo)?.handle.titulo
  useEffect(() => {
    if (titulo) document.title = `${titulo} · EMSERTEC`
  }, [titulo])
  return (
    <>
      <IndicadorNavegacion />
      <Outlet />
    </>
  )
}
