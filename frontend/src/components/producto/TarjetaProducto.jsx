import { motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { Box, ShoppingCart } from 'lucide-react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import emblema from '@/assets/marca/emblema.webp'
import { agregarAlCarrito } from '@/carrito/carrito'
import { volarAlCarrito } from '@/carrito/volarAlCarrito'
import { formatoBs } from '@/utilidades/formato'

export const CAMPOS_TARJETA = `
  id slug nombre precioVenta imagenUrl esPreventa disponible stockTotal
  marca { id nombre } modelo3d { id }
`

/** Tarjeta de producto con inclinación 3D al pasar el cursor. */
export default function TarjetaProducto({ producto }) {
  const rx = useMotionValue(0)
  const ry = useMotionValue(0)
  const rotX = useSpring(useTransform(ry, [-0.5, 0.5], [8, -8]), { stiffness: 220, damping: 18 })
  const rotY = useSpring(useTransform(rx, [-0.5, 0.5], [-10, 10]), { stiffness: 220, damping: 18 })

  function mover(evento) {
    const caja = evento.currentTarget.getBoundingClientRect()
    rx.set((evento.clientX - caja.left) / caja.width - 0.5)
    ry.set((evento.clientY - caja.top) / caja.height - 0.5)
  }

  function agregar(evento) {
    evento.preventDefault()
    agregarAlCarrito(producto)
    volarAlCarrito(evento.currentTarget.closest('article')?.querySelector('img'), producto.imagenUrl || emblema)
    toast.success('Agregado al carrito', { description: producto.nombre })
  }

  return (
    <motion.article
      style={{ rotateX: rotX, rotateY: rotY, transformPerspective: 900 }}
      onPointerMove={mover}
      onPointerLeave={() => { rx.set(0); ry.set(0) }}
      whileHover={{ y: -6 }}
      className="group relative h-full"
    >
      <Link
        to={`/producto/${producto.slug}`}
        className="corte-diagonal flex h-full flex-col overflow-hidden border border-white/5 bg-negro-850 transition-colors duration-300 group-hover:border-rojo-500/60"
      >
        <div className="relative aspect-square overflow-hidden bg-gradient-to-b from-negro-800 to-negro-900">
          <motion.img
            src={producto.imagenUrl || emblema}
            alt={producto.nombre}
            loading="lazy"
            className={`size-full transition-transform duration-700 group-hover:scale-110 ${producto.imagenUrl ? 'object-cover' : 'object-contain p-12 opacity-20 grayscale'}`}
          />
          <div className="absolute top-3 left-3 flex flex-col gap-1.5">
            {producto.modelo3d && (
              <span className="flex items-center gap-1 bg-rojo-500 px-2 py-1 font-display text-[10px] font-black uppercase tracking-wider text-white shadow-brillo">
                <Box className="size-3" /> Ver en 3D
              </span>
            )}
            {producto.esPreventa && (
              <span className="bg-white px-2 py-1 font-display text-[10px] font-black uppercase tracking-wider text-negro-950">Preventa</span>
            )}
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-1 p-4">
          <p className="text-xs uppercase tracking-widest text-texto-tenue">{producto.marca?.nombre}</p>
          <h3 className="line-clamp-2 font-display text-sm font-bold leading-snug sm:text-base">{producto.nombre}</h3>
          <div className="mt-auto flex items-end justify-between gap-2 pt-3">
            <p className="font-display text-lg font-black text-rojo-400 sm:text-xl">{formatoBs(producto.precioVenta)}</p>
            {!producto.esPreventa && producto.disponible && (
              <motion.button
                onClick={agregar}
                whileHover={{ scale: 1.15, rotate: -8 }}
                whileTap={{ scale: 0.8 }}
                aria-label={`Agregar ${producto.nombre} al carrito`}
                className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-rojo-500 text-white shadow-brillo"
              >
                <ShoppingCart className="size-4" />
              </motion.button>
            )}
          </div>
          {!producto.esPreventa && !producto.disponible && <p className="text-xs font-bold uppercase text-texto-tenue">Agotado</p>}
        </div>
      </Link>
    </motion.article>
  )
}
