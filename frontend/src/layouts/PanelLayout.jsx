import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'
import { AnimatePresence, motion } from 'motion/react'
import { Bell, ChevronsLeft, ExternalLink, LogOut, Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useMatches } from 'react-router'

import emblema from '@/assets/marca/emblema.webp'
import { useAuth } from '@/auth/contexto'
import PaginaCongelada from '@/components/layout/PaginaCongelada'
import SinAcceso from '@/components/panel/SinAcceso'
import { menuPermitido, seccionDeRuta } from '@/panel/menu'

const PAGOS_EN_REVISION = gql`query PagosEnRevision { cantidadPagosEnRevision }`
const ALERTAS_STOCK = gql`query AlertasStock { cantidadAlertasStock }`
const DEVOLUCIONES_POR_REVISAR = gql`query DevolucionesPorRevisar { cantidadDevolucionesPorRevisar }`
const ALERTA_QR = gql`query AlertaQrCobro { alertaQrCobro }`
const DANIADOS_PENDIENTES = gql`query ProductosDaniadosPendientes { cantidadProductosDaniadosPendientes }`
const CLAVE_COLAPSADO = 'emsertec.panel.colapsado'

function leerColapsado() {
  try {
    return localStorage.getItem(CLAVE_COLAPSADO) === '1'
  } catch {
    return false
  }
}

function Contador({ valor, colapsado }) {
  if (!valor) return null
  return (
    <motion.span
      key={valor}
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      transition={{ type: 'spring', stiffness: 500, damping: 18 }}
      className={`grid min-w-5 place-items-center rounded-full bg-rojo-500 px-1.5 text-[10px] font-black text-white shadow-brillo ${colapsado ? 'absolute top-1 right-1 h-4 min-w-4 px-1' : 'ml-auto h-5'}`}
    >
      {valor > 99 ? '99+' : valor}
    </motion.span>
  )
}

function MenuLateral({ colapsado = false, contadores, alNavegar }) {
  const { tienePermiso } = useAuth()
  return (
    <nav aria-label="Secciones del panel" className="flex-1 space-y-6 overflow-y-auto overflow-x-hidden px-3 py-5">
      {menuPermitido(tienePermiso).map((grupo, g) => (
        <div key={grupo.grupo}>
          <p className={`mb-2 px-3 font-display text-[10px] font-bold uppercase tracking-[0.25em] text-texto-tenue transition-opacity ${colapsado ? 'opacity-0' : ''}`}>{grupo.grupo}</p>
          <ul className="space-y-0.5">
            {grupo.items.map(({ a, texto, icono: Icono, exacto, contador }, i) => (
              <motion.li key={a} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * (g * 4 + i) }}>
                <NavLink to={a} end={exacto} onClick={alNavegar} title={colapsado ? texto : undefined} className="group relative flex h-10 items-center gap-3 px-3">
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span layoutId={`item-activo-${alNavegar ? 'movil' : 'escritorio'}`} className="absolute inset-0 border-l-2 border-rojo-500 bg-gradient-to-r from-rojo-500/20 to-transparent" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />
                      )}
                      <Icono className={`relative size-[18px] shrink-0 transition-all duration-300 group-hover:scale-110 ${isActive ? 'text-rojo-400 drop-shadow-[0_0_8px_rgb(227_20_28/0.8)]' : 'text-texto-tenue group-hover:text-white'}`} />
                      <span className={`relative truncate text-sm transition-colors ${isActive ? 'font-semibold text-white' : 'text-texto-suave group-hover:text-white'} ${colapsado ? 'sr-only' : ''}`}>{texto}</span>
                      <Contador valor={contadores[contador]} colapsado={colapsado} />
                    </>
                  )}
                </NavLink>
              </motion.li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

function TarjetaUsuario({ colapsado }) {
  const { usuario, cerrarSesion } = useAuth()
  const rol = usuario.esAdministrador ? 'Administrador' : usuario.roles?.map((r) => r.nombre).join(', ') || 'Personal'
  return (
    <div className="border-t border-white/5 p-3">
      <div className="flex items-center gap-3 px-1">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-rojo-500 font-display text-sm font-black shadow-brillo">{usuario.nombreCompleto?.[0]?.toUpperCase() ?? 'E'}</span>
        {!colapsado && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{usuario.nombreCompleto}</p>
            <p className="truncate text-xs text-texto-tenue">{rol}</p>
          </div>
        )}
        {!colapsado && (
          <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={cerrarSesion} aria-label="Cerrar sesión" title="Cerrar sesión" className="grid size-9 cursor-pointer place-items-center text-texto-tenue hover:text-rojo-400">
            <LogOut className="size-4" />
          </motion.button>
        )}
      </div>
    </div>
  )
}

function Marca({ colapsado }) {
  return (
    <Link to="/panel" className="flex h-16 shrink-0 items-center gap-2.5 border-b border-white/5 px-5">
      <motion.img src={emblema} alt="" className="h-8 w-auto drop-shadow-[0_0_12px_rgb(227_20_28/0.5)]" whileHover={{ rotate: -8, scale: 1.1 }} />
      {!colapsado && (
        <span className="font-display text-sm font-black tracking-[0.15em]">
          EMSER<span className="text-rojo-500">TEC</span> <span className="ml-1 text-[10px] tracking-[0.3em] text-texto-tenue">PANEL</span>
        </span>
      )}
    </Link>
  )
}

export default function PanelLayout() {
  const { pathname } = useLocation()
  const matches = useMatches()
  const { tienePermiso } = useAuth()
  const [colapsado, setColapsado] = useState(leerColapsado)
  const [menuMovil, setMenuMovil] = useState(false)

  const verPagos = tienePermiso('pagos.view_pago')
  const verStock = tienePermiso('inventario.view_controlproducto')
  const { data: pagos } = useQuery(PAGOS_EN_REVISION, { skip: !verPagos, pollInterval: 30000 })
  const { data: stock } = useQuery(ALERTAS_STOCK, { skip: !verStock, pollInterval: 60000 })
  const { data: devoluciones } = useQuery(DEVOLUCIONES_POR_REVISAR, { skip: !tienePermiso('ventas.view_devolucion'), pollInterval: 60000 })
  // Sin Libélula: falta el QR de cobro, venció o vence pronto
  const { data: qr } = useQuery(ALERTA_QR, { skip: !tienePermiso('pagos.view_qrcobro'), pollInterval: 300000 })
  const { data: daniados } = useQuery(DANIADOS_PENDIENTES, { skip: !tienePermiso('ventas.view_productodaniado'), pollInterval: 120000 })
  const contadores = {
    pagos: pagos?.cantidadPagosEnRevision, stock: stock?.cantidadAlertasStock,
    devoluciones: devoluciones?.cantidadDevolucionesPorRevisar, qr: qr?.alertaQrCobro,
    daniados: daniados?.cantidadProductosDaniadosPendientes,
  }

  const permisoRuta = matches.at(-1)?.handle?.permiso
  const ruta = seccionDeRuta(pathname)
  // Sin permiso de reportes, /panel es la bienvenida con accesos (no el dashboard)
  const seccion = ruta && tienePermiso(ruta.permiso) ? ruta : null
  const tituloPestana = seccion?.titulo ?? seccion?.texto ?? 'Inicio'
  useEffect(() => {
    document.title = `${tituloPestana} · Panel EMSERTEC`
  }, [tituloPestana])

  function alternarColapsado() {
    setColapsado((c) => {
      try {
        localStorage.setItem(CLAVE_COLAPSADO, c ? '0' : '1')
      } catch { /* sin almacenamiento */ }
      return !c
    })
  }

  return (
    <div className="flex min-h-dvh bg-negro-950">
      {/* Barra lateral de escritorio */}
      <motion.aside
        animate={{ width: colapsado ? 76 : 256 }}
        transition={{ type: 'spring', stiffness: 300, damping: 32 }}
        className="sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-white/5 bg-negro-900 lg:flex print:hidden"
      >
        <Marca colapsado={colapsado} />
        <MenuLateral colapsado={colapsado} contadores={contadores} />
        <TarjetaUsuario colapsado={colapsado} />
        <button onClick={alternarColapsado} aria-label={colapsado ? 'Expandir menú' : 'Contraer menú'} className="absolute top-20 -right-3 z-10 grid size-6 cursor-pointer place-items-center rounded-full border border-white/10 bg-negro-800 text-texto-suave transition-colors hover:border-rojo-500 hover:text-white">
          <motion.span animate={{ rotate: colapsado ? 180 : 0 }}><ChevronsLeft className="size-3.5" /></motion.span>
        </button>
      </motion.aside>

      {/* Menú en celular */}
      <AnimatePresence>
        {menuMovil && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMenuMovil(false)} className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm lg:hidden" />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 34 }}
              className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-rojo-500/30 bg-negro-900 lg:hidden"
            >
              <button onClick={() => setMenuMovil(false)} aria-label="Cerrar menú" className="absolute top-4 right-3 grid size-9 cursor-pointer place-items-center rounded-full hover:bg-white/10"><X className="size-5" /></button>
              <Marca />
              <MenuLateral contadores={contadores} alNavegar={() => setMenuMovil(false)} />
              <TarjetaUsuario />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-16 print:hidden items-center gap-3 border-b border-white/5 bg-negro-950/80 px-4 backdrop-blur-xl sm:px-6">
          <button onClick={() => setMenuMovil(true)} aria-label="Abrir menú" className="grid size-10 cursor-pointer place-items-center rounded-full hover:bg-white/10 lg:hidden"><Menu className="size-5" /></button>
          <AnimatePresence mode="wait">
            <motion.div key={seccion?.a ?? 'panel'} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="flex min-w-0 items-center gap-2.5">
              {seccion && <seccion.icono className="size-5 shrink-0 text-rojo-400" />}
              <span className="truncate font-display text-sm font-bold uppercase tracking-widest">{tituloPestana}</span>
            </motion.div>
          </AnimatePresence>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            {verPagos && (
              <Link to="/panel/pagos" aria-label="Comprobantes en revisión" className="relative grid size-10 place-items-center rounded-full hover:bg-white/10">
                <motion.span animate={contadores.pagos ? { rotate: [0, -18, 18, -10, 0] } : {}} transition={{ duration: 0.8, repeat: Infinity, repeatDelay: 4 }}><Bell className="size-5" /></motion.span>
                <Contador valor={contadores.pagos} colapsado />
              </Link>
            )}
            <Link to="/" className="flex h-9 items-center gap-2 border border-white/10 px-3 text-xs font-bold uppercase tracking-wider text-texto-suave transition-colors hover:border-rojo-500 hover:text-white">
              <ExternalLink className="size-3.5" /> <span className="hidden sm:inline">Ver tienda</span>
            </Link>
          </div>
        </header>

        <AnimatePresence mode="wait">
          <motion.main
            key={pathname}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="flex-1 p-4 sm:p-6 lg:p-8"
          >
            {permisoRuta && !tienePermiso(permisoRuta) ? <SinAcceso /> : <PaginaCongelada />}
          </motion.main>
        </AnimatePresence>
      </div>
    </div>
  )
}
