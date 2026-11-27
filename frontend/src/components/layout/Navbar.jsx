import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'motion/react'
import { LayoutDashboard, LogOut, Search, ShoppingCart, User } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'

import { useAuth } from '@/auth/contexto'
import { useCarrito } from '@/carrito/carrito'
import Logo from '@/components/marca/Logo'
import Boton from '@/components/ui/Boton'
import { detenerScroll } from '@/hooks/useScrollSuave'

const ENLACES = [
  { a: '/', texto: 'Inicio' },
  { a: '/catalogo', texto: 'Productos' },
  { a: '/preventa', texto: 'Preventas' },
  { a: '/envios', texto: 'Envíos' },
]

function IconoAccion({ to, etiqueta, children, onClick, id }) {
  const Componente = to ? Link : 'button'
  return (
    <motion.span whileHover={{ scale: 1.12, rotate: -4 }} whileTap={{ scale: 0.85 }} className="inline-flex">
      <Componente
        id={id}
        to={to}
        onClick={onClick}
        aria-label={etiqueta}
        className="relative grid size-10 cursor-pointer place-items-center rounded-full text-white/85 transition-colors hover:bg-white/10 hover:text-white"
      >
        {children}
      </Componente>
    </motion.span>
  )
}

/** /ingresar recordando la página actual para volver a ella tras iniciar sesión */
function useEnlaceIngresar() {
  const { pathname } = useLocation()
  return pathname === '/' ? '/ingresar' : `/ingresar?siguiente=${encodeURIComponent(pathname)}`
}

function MenuCuenta() {
  const { usuario, cerrarSesion } = useAuth()
  const enlaceIngresar = useEnlaceIngresar()
  const [abierto, setAbierto] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    const cerrar = (evento) => ref.current && !ref.current.contains(evento.target) && setAbierto(false)
    document.addEventListener('pointerdown', cerrar)
    return () => document.removeEventListener('pointerdown', cerrar)
  }, [])

  if (!usuario) {
    return (
      <Boton to={enlaceIngresar} tamano="sm" className="hidden sm:inline-flex">
        <User className="size-4" /> Ingresar
      </Boton>
    )
  }

  const inicial = usuario.nombreCompleto?.[0]?.toUpperCase() ?? '?'
  return (
    <div ref={ref} className="relative">
      <motion.button
        onClick={() => setAbierto((v) => !v)}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.9 }}
        aria-label="Menú de la cuenta"
        aria-expanded={abierto}
        className="grid size-10 cursor-pointer place-items-center rounded-full bg-rojo-500 font-display font-black text-white shadow-brillo"
      >
        {inicial}
      </motion.button>
      <AnimatePresence>
        {abierto && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className="absolute right-0 mt-3 w-60 origin-top-right overflow-hidden rounded-lg border border-white/10 bg-negro-850/95 p-2 shadow-2xl backdrop-blur-xl"
          >
            <p className="truncate px-3 pt-2 font-display text-sm font-bold">{usuario.nombreCompleto}</p>
            <p className="truncate px-3 pb-2 text-xs text-texto-tenue">{usuario.correo}</p>
            <div className="my-1 h-px bg-white/10" />
            {usuario.esPersonal ? (
              <OpcionMenu to="/panel" icono={LayoutDashboard} onClick={() => setAbierto(false)}>Panel administrativo</OpcionMenu>
            ) : (
              <OpcionMenu to="/mi-cuenta" icono={User} onClick={() => setAbierto(false)}>Mi cuenta</OpcionMenu>
            )}
            <OpcionMenu icono={LogOut} onClick={() => { setAbierto(false); cerrarSesion() }}>Cerrar sesión</OpcionMenu>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function OpcionMenu({ to, icono: Icono, children, onClick }) {
  const Componente = to ? Link : 'button'
  return (
    <Componente
      to={to}
      onClick={onClick}
      className="group flex w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-sm text-texto-suave transition-colors hover:bg-rojo-500/15 hover:text-white"
    >
      <Icono className="size-4 transition-transform group-hover:scale-110 group-hover:text-rojo-400" />
      {children}
    </Componente>
  )
}

function BotonHamburguesa({ abierto, onClick }) {
  return (
    <button onClick={onClick} aria-label={abierto ? 'Cerrar menú' : 'Abrir menú'} aria-expanded={abierto} className="relative z-[60] grid size-10 cursor-pointer place-items-center lg:hidden">
      <motion.span className="absolute h-0.5 w-6 bg-white" animate={abierto ? { rotate: 45, y: 0 } : { rotate: 0, y: -5 }} />
      <motion.span className="absolute h-0.5 w-6 bg-rojo-500" animate={abierto ? { rotate: -45, y: 0, width: 24 } : { rotate: 0, y: 5, width: 16 }} />
    </button>
  )
}

function MenuMovil({ abierto, cerrar }) {
  const { usuario } = useAuth()
  const enlaceIngresar = useEnlaceIngresar()
  return (
    <AnimatePresence>
      {abierto && (
        <motion.nav
          initial={{ clipPath: 'circle(0% at calc(100% - 2.5rem) 2.5rem)' }}
          animate={{ clipPath: 'circle(150% at calc(100% - 2.5rem) 2.5rem)' }}
          exit={{ clipPath: 'circle(0% at calc(100% - 2.5rem) 2.5rem)' }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="fondo-cuadricula fixed inset-0 z-50 flex flex-col justify-center bg-negro-950/98 px-6 lg:hidden"
        >
          <ul className="space-y-2">
            {[...ENLACES, usuario ? { a: usuario.esPersonal ? '/panel' : '/mi-cuenta', texto: usuario.esPersonal ? 'Panel' : 'Mi cuenta' } : { a: enlaceIngresar, texto: 'Ingresar' }].map((enlace, i) => (
              <motion.li
                key={enlace.a}
                initial={{ opacity: 0, x: 60 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.15 + i * 0.07, ease: [0.16, 1, 0.3, 1], duration: 0.6 }}
              >
                <NavLink
                  to={enlace.a}
                  end={enlace.a === '/'}
                  onClick={cerrar}
                  className={({ isActive }) => `block font-display text-4xl font-black uppercase tracking-tight transition-colors sm:text-5xl ${isActive ? 'text-rojo-500' : 'text-white hover:text-rojo-300'}`}
                >
                  {enlace.texto}
                </NavLink>
              </motion.li>
            ))}
          </ul>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="mt-12 text-sm text-texto-tenue">
            Santa Cruz de la Sierra · Envíos a toda Bolivia
          </motion.p>
        </motion.nav>
      )}
    </AnimatePresence>
  )
}

export default function Navbar() {
  const { scrollY } = useScroll()
  const [conFondo, setConFondo] = useState(false)
  const [menuAbierto, setMenuAbierto] = useState(false)
  const { cantidadTotal } = useCarrito()
  const { pathname } = useLocation()

  useMotionValueEvent(scrollY, 'change', (y) => setConFondo(y > 40))

  // Al cambiar de página se cierra el menú móvil (ajuste durante el render, sin efecto)
  const [rutaPrevia, setRutaPrevia] = useState(pathname)
  if (pathname !== rutaPrevia) {
    setRutaPrevia(pathname)
    setMenuAbierto(false)
  }
  useEffect(() => detenerScroll(menuAbierto), [menuAbierto])

  return (
    <>
      <motion.header
        initial={{ y: -100 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        className={`fixed inset-x-0 top-0 z-[55] transition-[background-color,border-color,backdrop-filter] duration-500 ${
          conFondo || menuAbierto ? 'border-b border-white/5 bg-negro-950/85 backdrop-blur-xl' : 'border-b border-transparent bg-transparent'
        }`}
      >
        <div className="contenedor flex h-16 items-center justify-between gap-4 sm:h-20">
          <Logo />

          <nav aria-label="Principal" className="hidden h-full items-center gap-1 lg:flex">
            {ENLACES.map((enlace) => (
              <NavLink key={enlace.a} to={enlace.a} end={enlace.a === '/'} className="relative flex h-full items-center px-4">
                {({ isActive }) => (
                  <>
                    <span className={`font-display text-sm font-bold uppercase tracking-widest transition-colors ${isActive ? 'text-white' : 'text-white/70 hover:text-white'}`}>
                      {enlace.texto}
                    </span>
                    {isActive && (
                      <motion.span layoutId="subrayado-nav" className="absolute inset-x-4 bottom-4 h-0.5 bg-rojo-500 shadow-brillo" transition={{ type: 'spring', stiffness: 380, damping: 30 }} />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-1 sm:gap-2">
            <IconoAccion to="/catalogo" etiqueta="Buscar productos">
              <Search className="size-5" />
            </IconoAccion>
            <IconoAccion id="icono-carrito" to="/carrito" etiqueta={`Carrito (${cantidadTotal})`}>
              <ShoppingCart className="size-5" />
              <AnimatePresence>
                {cantidadTotal > 0 && (
                  <motion.span
                    key={cantidadTotal}
                    initial={{ scale: 0, rotate: -30 }}
                    animate={{ scale: 1, rotate: 0 }}
                    exit={{ scale: 0 }}
                    transition={{ type: 'spring', stiffness: 600, damping: 14 }}
                    className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-rojo-500 px-1 text-[10px] font-bold text-white"
                  >
                    {cantidadTotal}
                  </motion.span>
                )}
              </AnimatePresence>
            </IconoAccion>
            <MenuCuenta />
            <BotonHamburguesa abierto={menuAbierto} onClick={() => setMenuAbierto((v) => !v)} />
          </div>
        </div>
      </motion.header>
      <MenuMovil abierto={menuAbierto} cerrar={() => setMenuAbierto(false)} />
    </>
  )
}
