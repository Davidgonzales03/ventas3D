import { AnimatePresence, motion } from 'motion/react'
import { Outlet, useLocation } from 'react-router'

import { BarraProgreso, BrilloCursor } from '@/components/animacion/Efectos'
import Footer from '@/components/layout/Footer'
import Navbar from '@/components/layout/Navbar'
import PaginaCongelada from '@/components/layout/PaginaCongelada'
import { useScrollSuave } from '@/hooks/useScrollSuave'

export default function TiendaLayout() {
  const { pathname } = useLocation()
  // "Mi cuenta" anima sus propias pestañas: aquí no se congela (si no, mostraría siempre la primera sección)
  const enCuenta = pathname.startsWith('/mi-cuenta')
  useScrollSuave()

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-clip">
      <BarraProgreso />
      <BrilloCursor />
      <Navbar />
      <AnimatePresence mode="wait">
        <motion.main
          key={enCuenta ? '/mi-cuenta' : pathname}
          className="relative z-10 flex-1"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        >
          {enCuenta ? <Outlet /> : <PaginaCongelada />}
        </motion.main>
      </AnimatePresence>
      <Footer />
    </div>
  )
}
