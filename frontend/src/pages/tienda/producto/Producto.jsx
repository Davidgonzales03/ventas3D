import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'
import { AnimatePresence, motion } from 'motion/react'
import { Box, CalendarClock, ChevronRight, Images, Minus, Plus, QrCode, RefreshCw, ScanEye, ShieldCheck, ShoppingCart, Truck, WifiOff, Zap } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { Aparecer, Escalonado, ItemEscalonado } from '@/components/animacion/Aparecer'
import CuentaRegresiva from '@/components/producto/CuentaRegresiva'
import TarjetaProducto, { CAMPOS_TARJETA } from '@/components/producto/TarjetaProducto'
import Boton from '@/components/ui/Boton'
import { agregarAlCarrito } from '@/carrito/carrito'
import { volarAlCarrito } from '@/carrito/volarAlCarrito'
import NoEncontrado from '@/pages/NoEncontrado'
import { formatoBs } from '@/utilidades/formato'

import Galeria from './Galeria'

// Three.js solo se descarga cuando un producto tiene modelo 3D
const Visor3D = lazy(() => import('@/components/visor3d/Visor3D'))
const VisorRA = lazy(() => import('@/components/visor3d/VisorRA'))

const PRODUCTO = gql`
  query Producto($slug: String) {
    producto(slug: $slug) {
      id codigo nombre slug modelo descripcion garantiaMeses precioVenta esPreventa fechaLanzamiento disponible stockTotal imagenUrl
      especificaciones { nombre valor }
      categoria { id nombre slug }
      marca { id nombre }
      imagenes { id url textoAlternativo }
      modelo3d { id archivoUrl posterUrl escala autoRotar velocidadRotacion entorno colorFondo intensidadLuz autor licencia fuenteUrl }
    }
  }
`

const RELACIONADOS = gql`
  query Relacionados($categoria: String) {
    productos(filtro: { categoriaSlug: $categoria }, orden: DESTACADOS, pagination: { limit: 5 }) {
      results { ${CAMPOS_TARJETA} }
    }
  }
`

function Pestanas({ opciones, actual, alCambiar, id }) {
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-white/10 [scrollbar-width:none]">
      {opciones.map(({ valor, texto, textoCorto, icono: Icono }) => (
        <button
          key={valor}
          role="tab"
          aria-selected={actual === valor}
          onClick={() => alCambiar(valor)}
          className={`relative flex shrink-0 cursor-pointer items-center gap-2 px-4 py-3 font-display text-xs font-bold uppercase tracking-widest whitespace-nowrap transition-colors ${actual === valor ? 'text-white' : 'text-texto-tenue hover:text-white'}`}
        >
          {Icono && <Icono className="size-4" />}
          {textoCorto ? <><span className="sm:hidden">{textoCorto}</span><span className="hidden sm:inline">{texto}</span></> : texto}
          {actual === valor && <motion.span layoutId={`pestana-${id}`} className="absolute inset-x-0 -bottom-px h-0.5 bg-rojo-500 shadow-brillo" />}
        </button>
      ))}
    </div>
  )
}

function EstadoStock({ producto }) {
  if (producto.esPreventa) {
    return <span className="flex items-center gap-2 text-sm font-bold text-white"><CalendarClock className="size-4 text-rojo-400" /> En preventa</span>
  }
  const { stockTotal: stock } = producto
  const [color, texto] = stock <= 0 ? ['bg-negro-500', 'Agotado'] : stock <= 3 ? ['bg-amber-400', `¡Últimas ${stock} unidades!`] : ['bg-emerald-400', `En stock (${stock} disponibles)`]
  return (
    <span className="flex items-center gap-2 text-sm text-texto-suave">
      <span className="relative flex size-2.5">
        {stock > 0 && <span className={`absolute inline-flex size-full animate-ping rounded-full opacity-75 ${color}`} />}
        <span className={`relative inline-flex size-2.5 rounded-full ${color}`} />
      </span>
      {texto}
    </span>
  )
}

function Paso({ etiqueta, deshabilitado, onClick, children }) {
  return (
    <motion.button
      whileTap={{ scale: 0.8 }}
      onClick={onClick}
      disabled={deshabilitado}
      aria-label={etiqueta}
      className="grid size-12 cursor-pointer place-items-center text-white transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"
    >
      {children}
    </motion.button>
  )
}

function SelectorCantidad({ cantidad, setCantidad, maximo }) {
  const sumar = (delta) => setCantidad((c) => Math.min(Math.max(1, c + delta), maximo))
  return (
    <div className="flex h-12 items-center border border-white/15">
      <Paso etiqueta="Restar uno" deshabilitado={cantidad <= 1} onClick={() => sumar(-1)}><Minus className="size-4" /></Paso>
      <div className="relative w-10 overflow-hidden text-center font-display text-lg font-bold">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={cantidad} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }} className="block">{cantidad}</motion.span>
        </AnimatePresence>
      </div>
      <Paso etiqueta="Sumar uno" deshabilitado={cantidad >= maximo} onClick={() => sumar(1)}><Plus className="size-4" /></Paso>
    </div>
  )
}

/** El servidor no respondió: no es lo mismo que un producto inexistente. */
function SinConexion({ reintentar }) {
  return (
    <section className="contenedor flex min-h-[70svh] flex-col items-center justify-center pt-24 text-center">
      <motion.div animate={{ opacity: [1, 0.4, 1] }} transition={{ duration: 1.6, repeat: Infinity }} className="grid size-20 place-items-center bg-rojo-500/15 text-rojo-400">
        <WifiOff className="size-10" />
      </motion.div>
      <h1 className="mt-6 text-2xl uppercase sm:text-4xl">No se pudo conectar con el servidor</h1>
      <p className="mt-2 max-w-md text-texto-suave">Revisa tu conexión e intenta de nuevo. Si estás en desarrollo, verifica que el backend esté encendido.</p>
      <Boton className="mt-8" onClick={reintentar}><RefreshCw className="size-4" /> Reintentar</Boton>
    </section>
  )
}

function Cargando() {
  return (
    <div className="contenedor grid gap-10 pt-32 lg:grid-cols-2">
      <div className="aspect-square animate-pulse bg-negro-850" />
      <div className="space-y-4">{[60, 90, 40, 70].map((w) => <div key={w} className="h-8 animate-pulse bg-negro-850" style={{ width: `${w}%` }} />)}</div>
    </div>
  )
}

export default function Producto() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const { data, loading, error, refetch } = useQuery(PRODUCTO, { variables: { slug } })
  const producto = data?.producto
  const { data: relacionados } = useQuery(RELACIONADOS, { variables: { categoria: producto?.categoria.slug }, skip: !producto })
  const [parametros] = useSearchParams()
  // ?vista=ra abre directo la realidad aumentada (es el enlace del QR que se muestra en la PC)
  const [vista, setVista] = useState(() => (['3d', 'fotos', 'ra'].includes(parametros.get('vista')) ? parametros.get('vista') : '3d'))
  const [detalle, setDetalle] = useState('especificaciones')
  const [cantidad, setCantidad] = useState(1)
  const medios = useRef(null)
  const nombre = producto?.nombre
  useEffect(() => {
    if (nombre) document.title = `${nombre} · EMSERTEC`
  }, [nombre])

  if (loading) return <Cargando />
  if (error && !producto) return <SinConexion reintentar={() => refetch()} />
  if (!producto) return <NoEncontrado />

  const imagenes = [producto.imagenUrl && { url: producto.imagenUrl }, ...producto.imagenes].filter(Boolean)
  const con3d = Boolean(producto.modelo3d)
  const vistaActual = con3d ? vista : 'fotos'
  const otros = (relacionados?.productos.results ?? []).filter((p) => p.id !== producto.id).slice(0, 4)

  function agregar(irAlCarrito) {
    agregarAlCarrito(producto, cantidad)
    volarAlCarrito(medios.current, producto.imagenUrl || imagenes[0]?.url)
    if (irAlCarrito) navigate('/carrito')
    else toast.success(`${cantidad} × ${producto.nombre}`, { description: 'Agregado al carrito', action: { label: 'Ver carrito', onClick: () => navigate('/carrito') } })
  }

  return (
    <>
      <div className="contenedor pt-24 sm:pt-28">
        <motion.nav aria-label="Ruta" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="mb-6 flex flex-wrap items-center gap-1 text-xs text-texto-tenue">
          <Link to="/" className="hover:text-white">Inicio</Link> <ChevronRight className="size-3" />
          <Link to={`/catalogo?categoria=${producto.categoria.slug}`} className="hover:text-white">{producto.categoria.nombre}</Link> <ChevronRight className="size-3" />
          <span className="text-texto-suave">{producto.nombre}</span>
        </motion.nav>

        <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-12">
          {/* ------- Medios: 3D / fotos */}
          <motion.div ref={medios} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}>
            {con3d && (
              <Pestanas id="medios" actual={vistaActual} alCambiar={setVista} opciones={[
                { valor: '3d', texto: 'Vista 3D', textoCorto: '3D', icono: Box },
                { valor: 'fotos', texto: 'Fotos', icono: Images },
                { valor: 'ra', texto: 'Realidad aumentada', textoCorto: 'RA', icono: ScanEye },
              ]} />
            )}
            <div className="corte-diagonal mt-3 overflow-hidden border border-white/5">
              <AnimatePresence mode="wait">
                <motion.div key={vistaActual} initial={{ opacity: 0, rotateY: -20 }} animate={{ opacity: 1, rotateY: 0 }} exit={{ opacity: 0, rotateY: 20 }} transition={{ duration: 0.4 }} style={{ transformPerspective: 1200 }}>
                  {vistaActual === '3d' ? (
                    <Suspense fallback={<div className="grid aspect-square place-items-center bg-negro-900 text-sm text-texto-tenue">Preparando visor 3D…</div>}>
                      <Visor3D modelo={producto.modelo3d} nombre={producto.nombre} />
                    </Suspense>
                  ) : vistaActual === 'ra' ? (
                    <Suspense fallback={<div className="grid aspect-square place-items-center bg-negro-900 text-sm text-texto-tenue">Preparando realidad aumentada…</div>}>
                      <VisorRA modelo={producto.modelo3d} nombre={producto.nombre} />
                    </Suspense>
                  ) : (
                    <Galeria imagenes={imagenes} nombre={producto.nombre} />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>

          {/* ------- Información y compra */}
          <div className="lg:sticky lg:top-28 lg:self-start">
            <Escalonado intervalo={0.07}>
              <ItemEscalonado>
                <p className="text-xs font-bold uppercase tracking-[0.3em] text-rojo-400">{producto.marca.nombre}</p>
                <h1 className="mt-2 text-3xl leading-tight sm:text-4xl">{producto.nombre}</h1>
                <p className="mt-1 text-xs text-texto-tenue">Código: {producto.codigo}{producto.modelo && ` · Modelo: ${producto.modelo}`}</p>
              </ItemEscalonado>
              <ItemEscalonado className="mt-6 flex flex-wrap items-end justify-between gap-4">
                <p className="font-display text-4xl font-black text-white sm:text-5xl">{formatoBs(producto.precioVenta)}</p>
                <EstadoStock producto={producto} />
              </ItemEscalonado>

              {producto.esPreventa && producto.fechaLanzamiento && (
                <ItemEscalonado className="mt-6 border border-rojo-500/30 bg-rojo-900/20 p-5">
                  <p className="mb-3 text-sm text-texto-suave">Lanzamiento el <b className="text-white">{new Date(`${producto.fechaLanzamiento}T00:00:00`).toLocaleDateString('es-BO', { day: 'numeric', month: 'long', year: 'numeric' })}</b>. Reserva pagando el total y recíbelo entre los primeros.</p>
                  <CuentaRegresiva fecha={producto.fechaLanzamiento} />
                </ItemEscalonado>
              )}

              <ItemEscalonado className="mt-8">
                {producto.esPreventa ? (
                  <Boton to={`/checkout?preventa=${producto.slug}`} tamano="lg" className="w-full"><CalendarClock className="size-5" /> Reservar ahora</Boton>
                ) : producto.disponible ? (
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <SelectorCantidad cantidad={cantidad} setCantidad={setCantidad} maximo={producto.stockTotal} />
                    <Boton tamano="lg" className="flex-1" onClick={() => agregar(false)}><ShoppingCart className="size-5" /> Agregar al carrito</Boton>
                    <Boton tamano="lg" variante="contorno" onClick={() => agregar(true)}><Zap className="size-5" /> Comprar</Boton>
                  </div>
                ) : (
                  <Boton tamano="lg" variante="oscuro" disabled className="w-full">Agotado</Boton>
                )}
              </ItemEscalonado>

              <ItemEscalonado className="mt-8 grid grid-cols-3 gap-2 text-center">
                {[
                  { icono: Truck, texto: 'Envíos a toda Bolivia', a: '/envios' },
                  { icono: ShieldCheck, texto: producto.garantiaMeses ? `Garantía ${producto.garantiaMeses} meses` : 'Producto original' },
                  { icono: QrCode, texto: 'Paga con QR o efectivo' },
                ].map(({ icono: Icono, texto, a }) => {
                  const contenido = (
                    <motion.div whileHover={{ y: -4 }} className="flex h-full flex-col items-center gap-2 border border-white/5 bg-negro-850 p-3 transition-colors hover:border-rojo-500/40">
                      <Icono className="size-5 text-rojo-400" />
                      <span className="text-[11px] leading-tight text-texto-suave sm:text-xs">{texto}</span>
                    </motion.div>
                  )
                  return a ? <Link key={texto} to={a}>{contenido}</Link> : <div key={texto}>{contenido}</div>
                })}
              </ItemEscalonado>
            </Escalonado>
          </div>
        </div>

        {/* ------- Especificaciones y descripción */}
        <Aparecer className="mt-16 max-w-4xl">
          <Pestanas id="detalle" actual={detalle} alCambiar={setDetalle} opciones={[{ valor: 'especificaciones', texto: 'Especificaciones' }, { valor: 'descripcion', texto: 'Descripción' }]} />
          <AnimatePresence mode="wait">
            <motion.div key={detalle} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.3 }} className="py-6">
              {detalle === 'especificaciones' ? (
                producto.especificaciones.length ? (
                  <dl className="divide-y divide-white/5">
                    {producto.especificaciones.map((e, i) => (
                      <motion.div key={e.nombre} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} className="grid grid-cols-[minmax(110px,1fr)_2fr] gap-4 py-3 text-sm transition-colors hover:bg-white/[0.02]">
                        <dt className="font-bold text-texto-suave">{e.nombre}</dt>
                        <dd>{e.valor}</dd>
                      </motion.div>
                    ))}
                  </dl>
                ) : <p className="text-sm text-texto-tenue">Sin especificaciones registradas.</p>
              ) : (
                <p className="leading-relaxed whitespace-pre-line text-texto-suave">{producto.descripcion || 'Sin descripción.'}</p>
              )}
            </motion.div>
          </AnimatePresence>
        </Aparecer>
      </div>

      {otros.length > 0 && (
        <section className="contenedor mt-12">
          <Aparecer><h2 className="mb-8 text-2xl uppercase sm:text-3xl">También te puede interesar</h2></Aparecer>
          <Escalonado className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {otros.map((p) => <ItemEscalonado key={p.id}><TarjetaProducto producto={p} /></ItemEscalonado>)}
          </Escalonado>
        </section>
      )}
    </>
  )
}
