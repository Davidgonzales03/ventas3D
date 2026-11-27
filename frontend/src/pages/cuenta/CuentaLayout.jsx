import { AnimatePresence, motion } from 'motion/react'
import { CalendarClock, Package, UserCog } from 'lucide-react'
import { NavLink, useLocation } from 'react-router'

import { useAuth } from '@/auth/contexto'
import EncabezadoPagina from '@/components/layout/EncabezadoPagina'
import PaginaCongelada from '@/components/layout/PaginaCongelada'

const SECCIONES = [
  { a: '/mi-cuenta/pedidos', texto: 'Mis pedidos', icono: Package },
  { a: '/mi-cuenta/preventas', texto: 'Mis preventas', icono: CalendarClock },
  { a: '/mi-cuenta/perfil', texto: 'Mi perfil', icono: UserCog },
]

export default function CuentaLayout() {
  const { usuario } = useAuth()
  const { pathname } = useLocation()
  return (
    <>
      <EncabezadoPagina etiqueta="Mi cuenta" titulo={`Hola, ${usuario?.cliente?.nombre ?? ''}`} texto="Sigue tus pedidos, paga tus reservas y actualiza tus datos." />
      <div className="contenedor py-8">
        <nav aria-label="Secciones de mi cuenta" className="mb-8 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-white/10 [scrollbar-width:none]">
          {SECCIONES.map(({ a, texto, icono: Icono }) => (
            <NavLink key={a} to={a} className="relative flex shrink-0 items-center gap-2 px-4 py-3">
              {({ isActive }) => (
                <>
                  <Icono className={`size-4 ${isActive ? 'text-rojo-400' : 'text-texto-tenue'}`} />
                  <span className={`font-display text-xs font-bold uppercase tracking-widest ${isActive ? 'text-white' : 'text-texto-tenue hover:text-white'}`}>{texto}</span>
                  {isActive && <motion.span layoutId="seccion-cuenta" className="absolute inset-x-0 bottom-0 h-0.5 bg-rojo-500 shadow-brillo" />}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <AnimatePresence mode="wait">
          <motion.div key={pathname} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
            <PaginaCongelada />
          </motion.div>
        </AnimatePresence>
      </div>
    </>
  )
}
