import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, ArrowRight, Minus, Plus, ShieldCheck, ShoppingBag, Trash2, Truck } from 'lucide-react'
import { Link } from 'react-router'

import emblema from '@/assets/marca/emblema.webp'
import { cambiarCantidad, quitarDelCarrito, useCarrito, vaciarCarrito } from '@/carrito/carrito'
import EncabezadoPagina from '@/components/layout/EncabezadoPagina'
import Boton from '@/components/ui/Boton'
import { formatoBs } from '@/utilidades/formato'

export const REVISAR_CARRITO = gql`
  query RevisarCarrito($lineas: [LineaCarritoInput!]!) {
    revisarCarrito(lineas: $lineas) {
      valido subtotal
      items { productoId cantidad precioUnitario subtotal stockDisponible disponible mensaje producto { id slug nombre imagenUrl marca { id nombre } } }
    }
  }
`

function CarritoVacio() {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="corte-diagonal mx-auto max-w-lg border border-dashed border-white/10 bg-negro-900 p-12 text-center">
      <motion.div animate={{ rotate: [0, -12, 12, -6, 0], y: [0, -6, 0] }} transition={{ duration: 2.2, repeat: Infinity, repeatDelay: 0.8 }} className="mx-auto w-fit">
        <ShoppingBag className="size-16 text-rojo-500" />
      </motion.div>
      <p className="mt-5 font-display text-2xl font-black uppercase">Tu carrito está vacío</p>
      <p className="mt-2 text-sm text-texto-suave">Explora el catálogo y mira cada producto en 3D antes de elegir.</p>
      <Boton to="/catalogo" className="mt-8">Ver productos <ArrowRight className="size-4" /></Boton>
    </motion.div>
  )
}

function FilaProducto({ item, revision }) {
  const producto = revision?.producto
  const maximo = revision?.stockDisponible || item.cantidad
  return (
    <motion.li
      layout
      initial={{ opacity: 0, x: -30 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 80, height: 0, marginBottom: 0, transition: { duration: 0.35 } }}
      className={`group relative flex gap-4 overflow-hidden border bg-negro-850 p-3 transition-colors sm:p-4 ${revision && !revision.disponible ? 'border-amber-400/40' : 'border-white/5 hover:border-rojo-500/40'}`}
    >
      <Link to={`/producto/${item.slug}`} className="size-20 shrink-0 overflow-hidden bg-negro-900 sm:size-24">
        <img src={producto?.imagenUrl || item.imagenUrl || emblema} alt="" className={`size-full transition-transform duration-500 group-hover:scale-110 ${producto?.imagenUrl || item.imagenUrl ? 'object-cover' : 'object-contain p-4 opacity-30'}`} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-[10px] uppercase tracking-widest text-texto-tenue">{producto?.marca.nombre}</p>
        <Link to={`/producto/${item.slug}`} className="line-clamp-2 font-display text-sm font-bold hover:text-rojo-300 sm:text-base">{producto?.nombre ?? item.nombre}</Link>
        {revision?.mensaje && (
          <p className="flex items-center gap-1.5 text-xs text-amber-300"><AlertTriangle className="size-3.5" /> {revision.mensaje}</p>
        )}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex h-9 items-center border border-white/15">
            <motion.button whileTap={{ scale: 0.8 }} aria-label="Restar uno" onClick={() => cambiarCantidad(item.productoId, item.cantidad - 1)} className="grid size-9 cursor-pointer place-items-center hover:bg-white/10"><Minus className="size-3.5" /></motion.button>
            <span className="relative w-8 overflow-hidden text-center font-display text-sm font-bold">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={item.cantidad} initial={{ y: -14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 14, opacity: 0 }} className="block">{item.cantidad}</motion.span>
              </AnimatePresence>
            </span>
            <motion.button whileTap={{ scale: 0.8 }} aria-label="Sumar uno" disabled={item.cantidad >= maximo} onClick={() => cambiarCantidad(item.productoId, item.cantidad + 1)} className="grid size-9 cursor-pointer place-items-center hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"><Plus className="size-3.5" /></motion.button>
          </div>
          <p className="font-display text-lg font-black">{formatoBs(revision?.subtotal ?? item.precio * item.cantidad)}</p>
        </div>
      </div>
      <motion.button
        whileHover={{ scale: 1.15, rotate: -10 }}
        whileTap={{ scale: 0.8 }}
        onClick={() => quitarDelCarrito(item.productoId)}
        aria-label={`Quitar ${item.nombre}`}
        className="absolute top-2 right-2 grid size-8 cursor-pointer place-items-center rounded-full text-texto-tenue hover:bg-rojo-500/20 hover:text-rojo-300"
      >
        <Trash2 className="size-4" />
      </motion.button>
    </motion.li>
  )
}

export default function Carrito() {
  const { items, cantidadTotal } = useCarrito()
  const lineas = items.map((i) => ({ productoId: i.productoId, cantidad: i.cantidad }))
  const { data, previousData, error } = useQuery(REVISAR_CARRITO, { variables: { lineas }, skip: items.length === 0, fetchPolicy: 'network-only' })
  const revision = (data ?? previousData)?.revisarCarrito
  const porProducto = new Map(revision?.items.map((r) => [r.productoId, r]) ?? [])

  return (
    <>
      <EncabezadoPagina etiqueta="Tu compra" titulo="Carrito" texto={cantidadTotal ? `${cantidadTotal} producto${cantidadTotal === 1 ? '' : 's'} listos para pedir.` : undefined} />
      <section className="contenedor py-10">
        {items.length === 0 ? (
          <CarritoVacio />
        ) : (
          <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
            <div>
              <ul className="space-y-3">
                <AnimatePresence initial={false}>
                  {items.map((item) => <FilaProducto key={item.productoId} item={item} revision={porProducto.get(item.productoId)} />)}
                </AnimatePresence>
              </ul>
              <button onClick={vaciarCarrito} className="mt-4 flex cursor-pointer items-center gap-2 text-xs text-texto-tenue hover:text-rojo-300"><Trash2 className="size-3.5" /> Vaciar carrito</button>
            </div>

            <motion.aside initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} className="lg:sticky lg:top-28 lg:self-start">
              <div className="corte-diagonal border border-white/10 bg-negro-900 p-6">
                <h2 className="text-lg uppercase">Resumen</h2>
                <dl className="mt-5 space-y-3 text-sm">
                  <div className="flex justify-between"><dt className="text-texto-suave">Subtotal</dt><dd className="font-bold">{revision ? formatoBs(revision.subtotal) : '…'}</dd></div>
                  <div className="flex justify-between"><dt className="text-texto-suave">Envío</dt><dd className="text-texto-tenue">Se calcula en el siguiente paso</dd></div>
                </dl>
                <div className="my-5 h-px bg-white/10" />
                <div className="flex items-end justify-between">
                  <span className="text-sm text-texto-suave">Total estimado</span>
                  <motion.span key={revision?.subtotal} initial={{ scale: 1.15, color: '#ff3434' }} animate={{ scale: 1, color: '#f4f4f5' }} className="font-display text-3xl font-black">{revision ? formatoBs(revision.subtotal) : '…'}</motion.span>
                </div>
                {error && <p className="mt-4 text-xs text-rojo-300">No se pudo verificar el carrito con el servidor.</p>}
                {revision && !revision.valido && <p className="mt-4 text-xs text-amber-300">Ajusta los productos marcados para continuar.</p>}
                <Boton to={revision?.valido ? '/checkout' : undefined} disabled={!revision?.valido} tamano="lg" className="mt-6 w-full">
                  Continuar <ArrowRight className="size-5" />
                </Boton>
                <ul className="mt-6 space-y-2 text-xs text-texto-tenue">
                  <li className="flex items-center gap-2"><ShieldCheck className="size-4 text-rojo-400" /> Precios y stock verificados con la tienda</li>
                  <li className="flex items-center gap-2"><Truck className="size-4 text-rojo-400" /> Retiro gratis, delivery o envío a toda Bolivia</li>
                </ul>
              </div>
            </motion.aside>
          </div>
        )}
      </section>
    </>
  )
}
