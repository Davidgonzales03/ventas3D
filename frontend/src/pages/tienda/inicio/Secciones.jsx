import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'
import { motion, useScroll, useTransform } from 'motion/react'
import {
  ArrowRight, Box, Cpu, HardDrive, Headphones, Laptop, Monitor, Mouse, Package, PcCase, QrCode,
  Rotate3d, Router, ShieldCheck, Truck, ZoomIn,
} from 'lucide-react'
import { useRef } from 'react'
import { Link } from 'react-router'

import { Aparecer, Escalonado, ItemEscalonado } from '@/components/animacion/Aparecer'
import TarjetaProducto, { CAMPOS_TARJETA } from '@/components/producto/TarjetaProducto'
import Boton from '@/components/ui/Boton'

// ---------------------------------------------------------------- Franja de beneficios

const BENEFICIOS = [
  { icono: Rotate3d, texto: 'Productos en 3D' },
  { icono: Truck, texto: 'Envíos a toda Bolivia' },
  { icono: QrCode, texto: 'Paga con QR o efectivo' },
  { icono: ShieldCheck, texto: 'Garantía en todos los equipos' },
  { icono: Box, texto: 'Preventa de lanzamientos' },
]

export function FranjaBeneficios() {
  const fila = [...BENEFICIOS, ...BENEFICIOS]
  return (
    <section aria-label="Beneficios" className="relative -rotate-1 overflow-hidden border-y border-rojo-500/30 bg-rojo-500 py-4">
      <motion.ul className="flex w-max gap-12" animate={{ x: ['0%', '-50%'] }} transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}>
        {fila.map(({ icono: Icono, texto }, i) => (
          <li key={i} className="flex items-center gap-3 font-display text-sm font-black uppercase tracking-widest whitespace-nowrap text-white sm:text-base">
            <Icono className="size-5" /> {texto} <span className="text-negro-950">✦</span>
          </li>
        ))}
      </motion.ul>
    </section>
  )
}

// ---------------------------------------------------------------- Categorías (desde el backend)

const CATEGORIAS = gql`
  query Categorias { categorias { id nombre slug descripcion cantidadProductos } }
`

const ICONOS = {
  laptops: Laptop,
  'computadoras-de-escritorio': PcCase,
  monitores: Monitor,
  componentes: Cpu,
  almacenamiento: HardDrive,
  perifericos: Mouse,
  audio: Headphones,
  redes: Router,
}

function TarjetaCategoria({ categoria }) {
  const Icono = ICONOS[categoria.slug] ?? Package
  // Foco de luz que sigue al cursor dentro de la tarjeta
  const mover = (evento) => {
    const caja = evento.currentTarget.getBoundingClientRect()
    evento.currentTarget.style.setProperty('--x', `${evento.clientX - caja.left}px`)
    evento.currentTarget.style.setProperty('--y', `${evento.clientY - caja.top}px`)
  }
  return (
    <Link
      to={`/catalogo?categoria=${categoria.slug}`}
      onPointerMove={mover}
      className="group corte-diagonal relative flex h-full flex-col gap-4 overflow-hidden border border-white/5 bg-negro-850 p-5 transition-all duration-300 hover:-translate-y-1 hover:border-rojo-500/50 sm:p-6"
    >
      <span aria-hidden className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" style={{ background: 'radial-gradient(240px circle at var(--x) var(--y), rgb(227 20 28 / 0.18), transparent 70%)' }} />
      <motion.span whileHover={{ rotate: [0, -12, 12, 0] }} className="relative grid size-12 place-items-center bg-negro-700 text-rojo-400 transition-colors group-hover:bg-rojo-500 group-hover:text-white">
        <Icono className="size-6" />
      </motion.span>
      <div className="relative">
        <h3 className="font-display text-base font-bold uppercase sm:text-lg">{categoria.nombre}</h3>
        <p className="mt-1 line-clamp-2 text-xs text-texto-tenue sm:text-sm">{categoria.descripcion}</p>
      </div>
      <span className="relative mt-auto flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-texto-suave transition-colors group-hover:text-rojo-400">
        {categoria.cantidadProductos} productos <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
      </span>
    </Link>
  )
}

function EncabezadoSeccion({ etiqueta, titulo, accion }) {
  return (
    <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <Aparecer>
        <span className="font-display text-xs font-bold uppercase tracking-[0.3em] text-rojo-400">{etiqueta}</span>
        <h2 className="mt-2 text-3xl uppercase sm:text-4xl lg:text-5xl">{titulo}</h2>
      </Aparecer>
      {accion && <Aparecer retraso={0.15}>{accion}</Aparecer>}
    </div>
  )
}

function Esqueleto({ cantidad, className }) {
  return Array.from({ length: cantidad }, (_, i) => (
    <div key={i} className={`animate-pulse bg-negro-850 ${className}`} />
  ))
}

function AvisoSinConexion() {
  return (
    <p className="border border-rojo-500/30 bg-rojo-900/20 p-4 text-sm text-rojo-300">
      No pudimos conectar con el servidor. Verifica que el backend esté encendido (<code>manage.py runserver</code>).
    </p>
  )
}

export function Categorias() {
  const { data, loading, error } = useQuery(CATEGORIAS)
  return (
    <section className="contenedor py-20 sm:py-28">
      <EncabezadoSeccion etiqueta="Explora" titulo="Categorías" accion={<Boton to="/catalogo" variante="contorno">Ver todo <ArrowRight className="size-4" /></Boton>} />
      {error && <AvisoSinConexion />}
      {loading && <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"><Esqueleto cantidad={8} className="h-48" /></div>}
      {data && (
        <Escalonado className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {data.categorias.map((categoria) => (
            <ItemEscalonado key={categoria.id}><TarjetaCategoria categoria={categoria} /></ItemEscalonado>
          ))}
        </Escalonado>
      )}
    </section>
  )
}

// ---------------------------------------------------------------- Destacados

const DESTACADOS = gql`
  query Destacados {
    productos(filtro: { destacado: true }, orden: DESTACADOS, pagination: { limit: 8 }) {
      results { ${CAMPOS_TARJETA} }
    }
  }
`

export function Destacados() {
  const { data, loading } = useQuery(DESTACADOS)
  const productos = data?.productos.results ?? []
  return (
    <section className="contenedor py-12 sm:py-20">
      <EncabezadoSeccion etiqueta="Lo mejor" titulo="Destacados" />
      {loading && <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4"><Esqueleto cantidad={4} className="aspect-[3/4]" /></div>}
      {!loading && productos.length === 0 && (
        <Aparecer className="corte-diagonal border border-dashed border-white/10 bg-negro-900 p-10 text-center">
          <motion.div animate={{ rotateY: 360 }} transition={{ duration: 6, repeat: Infinity, ease: 'linear' }} className="mx-auto mb-4 w-fit">
            <Rotate3d className="size-12 text-rojo-500" />
          </motion.div>
          <p className="font-display text-xl font-bold uppercase">Muy pronto</p>
          <p className="mt-2 text-sm text-texto-suave">Estamos cargando el catálogo. Los productos destacados aparecerán aquí.</p>
        </Aparecer>
      )}
      {productos.length > 0 && (
        <Escalonado className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {productos.map((producto) => (
            <ItemEscalonado key={producto.id}><TarjetaProducto producto={producto} /></ItemEscalonado>
          ))}
        </Escalonado>
      )}
    </section>
  )
}

// ---------------------------------------------------------------- Llamado a la experiencia 3D

const PASOS = [
  { icono: Rotate3d, titulo: 'Gira 360°', texto: 'Arrastra para ver el producto desde cualquier ángulo.' },
  { icono: ZoomIn, titulo: 'Acerca', texto: 'Revisa puertos, acabados y cada detalle.' },
  { icono: Box, titulo: 'Compra seguro', texto: 'Sabes exactamente lo que recibirás.' },
]

export function Experiencia3D() {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const xTexto = useTransform(scrollYProgress, [0, 1], ['10%', '-30%'])

  return (
    <section ref={ref} className="relative overflow-hidden py-24 sm:py-32">
      <motion.p aria-hidden style={{ x: xTexto }} className="pointer-events-none absolute top-1/2 -translate-y-1/2 font-display text-[22vw] leading-none font-black whitespace-nowrap text-white/[0.03] uppercase">
        Tecnología en 3D
      </motion.p>
      <div className="contenedor relative grid items-center gap-12 lg:grid-cols-2">
        <Aparecer>
          <span className="font-display text-xs font-bold uppercase tracking-[0.3em] text-rojo-400">No solo fotos</span>
          <h2 className="mt-3 text-4xl uppercase sm:text-5xl lg:text-6xl">
            Toca la tecnología <span className="text-rojo-500">antes</span> de comprarla
          </h2>
          <p className="mt-5 max-w-lg text-texto-suave">Cada producto con modelo 3D se puede girar, acercar y explorar desde tu PC o tu celular.</p>
          <Boton to="/catalogo?con3d=1" tamano="lg" className="mt-8">Explorar en 3D <Rotate3d className="size-5" /></Boton>
        </Aparecer>
        <Escalonado className="grid gap-4" intervalo={0.15}>
          {PASOS.map(({ icono: Icono, titulo, texto }, i) => (
            <ItemEscalonado key={titulo}>
              <motion.div whileHover={{ x: 12 }} className="corte-diagonal flex items-center gap-5 border border-white/5 bg-negro-850 p-5 transition-colors hover:border-rojo-500/40">
                <span className="font-display text-4xl font-black text-rojo-500/30">0{i + 1}</span>
                <span className="grid size-12 shrink-0 place-items-center bg-rojo-500 text-white shadow-brillo"><Icono className="size-6" /></span>
                <div>
                  <h3 className="font-display font-bold uppercase">{titulo}</h3>
                  <p className="text-sm text-texto-suave">{texto}</p>
                </div>
              </motion.div>
            </ItemEscalonado>
          ))}
        </Escalonado>
      </div>
    </section>
  )
}
