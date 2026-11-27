import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'
import { motion } from 'motion/react'
import { BellRing, CalendarClock, CreditCard, PackageCheck, Rocket } from 'lucide-react'
import { Link } from 'react-router'

import emblema from '@/assets/marca/emblema.webp'
import { Aparecer, Escalonado, ItemEscalonado } from '@/components/animacion/Aparecer'
import EncabezadoPagina from '@/components/layout/EncabezadoPagina'
import CuentaRegresiva from '@/components/producto/CuentaRegresiva'
import { CAMPOS_TARJETA } from '@/components/producto/TarjetaProducto'
import Boton from '@/components/ui/Boton'
import { formatoBs } from '@/utilidades/formato'

const PREVENTAS = gql`
  query Preventas {
    productos(filtro: { esPreventa: true }, orden: RECIENTES, pagination: { limit: 24 }) {
      results { ${CAMPOS_TARJETA} descripcion fechaLanzamiento }
    }
  }
`

const PASOS = [
  { icono: CalendarClock, titulo: 'Reserva', texto: 'Elige el lanzamiento y la forma de entrega.' },
  { icono: CreditCard, titulo: 'Paga el total', texto: 'Por QR o en efectivo en tienda. Tu unidad queda asegurada.' },
  { icono: BellRing, titulo: 'Te avisamos', texto: 'Cuando el producto llega, te notificamos.' },
  { icono: PackageCheck, titulo: 'Recíbelo', texto: 'Entre los primeros, al precio que reservaste.' },
]

function TarjetaLanzamiento({ producto, indice }) {
  const fecha = new Date(`${producto.fechaLanzamiento}T00:00:00`)
  return (
    <motion.article
      initial={{ opacity: 0, x: indice % 2 ? 60 : -60 }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
      className="group corte-diagonal grid overflow-hidden border border-white/5 bg-negro-850 transition-colors hover:border-rojo-500/50 md:grid-cols-[1fr_1.2fr]"
    >
      <Link to={`/producto/${producto.slug}`} className="relative grid aspect-[4/3] place-items-center overflow-hidden bg-gradient-to-br from-negro-800 to-negro-950 md:aspect-auto">
        <motion.div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle,rgb(227_20_28/0.25),transparent_65%)]" animate={{ scale: [1, 1.2, 1] }} transition={{ duration: 5, repeat: Infinity }} />
        <img src={producto.imagenUrl || emblema} alt={producto.nombre} className={`relative transition-transform duration-700 group-hover:scale-110 ${producto.imagenUrl ? 'size-full object-cover' : 'w-1/2 opacity-40'}`} />
        <span className="absolute top-4 left-4 flex items-center gap-1.5 bg-white px-3 py-1 font-display text-[10px] font-black uppercase tracking-widest text-negro-950">
          <Rocket className="size-3" /> Preventa
        </span>
      </Link>
      <div className="flex flex-col gap-4 p-6 sm:p-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-rojo-400">{producto.marca.nombre}</p>
          <h2 className="mt-1 text-2xl uppercase sm:text-3xl">{producto.nombre}</h2>
          {producto.descripcion && <p className="mt-2 line-clamp-2 text-sm text-texto-suave">{producto.descripcion}</p>}
        </div>
        <div>
          <p className="mb-2 text-xs uppercase tracking-widest text-texto-tenue">Lanzamiento: {fecha.toLocaleDateString('es-BO', { day: 'numeric', month: 'long' })}</p>
          <CuentaRegresiva fecha={producto.fechaLanzamiento} compacto />
        </div>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
          <p className="font-display text-3xl font-black">{formatoBs(producto.precioVenta)}</p>
          <Boton to={`/producto/${producto.slug}`}>Reservar</Boton>
        </div>
      </div>
    </motion.article>
  )
}

export default function Preventa() {
  const { data, loading } = useQuery(PREVENTAS)
  const productos = data?.productos.results ?? []

  return (
    <>
      <EncabezadoPagina etiqueta="Lanzamientos" titulo="Preventas" texto="Reserva la tecnología que viene antes que nadie. Pagas hoy, la recibes apenas llegue." />

      <section className="contenedor py-14">
        <Escalonado className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" intervalo={0.12}>
          {PASOS.map(({ icono: Icono, titulo, texto }, i) => (
            <ItemEscalonado key={titulo}>
              <motion.div whileHover={{ y: -6 }} className="relative h-full overflow-hidden border border-white/5 bg-negro-900 p-5">
                <span className="absolute -top-3 -right-1 font-display text-7xl font-black text-white/[0.04]">{i + 1}</span>
                <motion.span whileHover={{ rotate: 360 }} transition={{ duration: 0.6 }} className="grid size-11 place-items-center bg-rojo-500 text-white shadow-brillo"><Icono className="size-5" /></motion.span>
                <h3 className="mt-4 font-display font-bold uppercase">{titulo}</h3>
                <p className="mt-1 text-xs text-texto-suave sm:text-sm">{texto}</p>
              </motion.div>
            </ItemEscalonado>
          ))}
        </Escalonado>
      </section>

      <section className="contenedor space-y-6">
        {loading && <div className="h-72 animate-pulse bg-negro-850" />}
        {!loading && productos.length === 0 && (
          <Aparecer className="corte-diagonal border border-dashed border-white/10 bg-negro-900 p-12 text-center">
            <Rocket className="mx-auto size-12 text-rojo-500" />
            <p className="mt-4 font-display text-xl font-bold uppercase">No hay preventas activas</p>
            <p className="mt-1 text-sm text-texto-suave">Vuelve pronto: anunciamos los lanzamientos aquí.</p>
          </Aparecer>
        )}
        {productos.map((producto, i) => <TarjetaLanzamiento key={producto.id} producto={producto} indice={i} />)}
      </section>
    </>
  )
}
