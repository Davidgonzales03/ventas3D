import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import emblemaHd from '@/assets/marca/emblema-hd.webp'
import { TituloAnimado } from '@/components/animacion/Aparecer'
import Boton from '@/components/ui/Boton'

const DIAPOSITIVAS = [
  {
    etiqueta: 'Experiencia 3D',
    titulo: 'Mira cada producto en 3D',
    texto: 'Gira, acerca y explora laptops, periféricos y componentes antes de comprarlos.',
    accion: { texto: 'Ver productos', a: '/catalogo' },
  },
  {
    etiqueta: 'Preventa',
    titulo: 'Reserva lo último en tecnología',
    texto: 'Asegura los nuevos lanzamientos antes que nadie y paga con QR.',
    accion: { texto: 'Ver preventas', a: '/preventa' },
  },
  {
    etiqueta: 'Envíos',
    titulo: 'Llegamos a toda Bolivia',
    texto: 'Delivery en Santa Cruz y envíos por transportadora a los 9 departamentos.',
    accion: { texto: 'Costos de envío', a: '/envios' },
  },
]

const DURACION_MS = 6500

function EmblemaInteractivo() {
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rotY = useSpring(useTransform(x, [-1, 1], [-18, 18]), { stiffness: 80, damping: 15 })
  const rotX = useSpring(useTransform(y, [-1, 1], [14, -14]), { stiffness: 80, damping: 15 })
  const desX = useSpring(useTransform(x, [-1, 1], [-30, 30]), { stiffness: 60, damping: 20 })

  useEffect(() => {
    const mover = (evento) => {
      x.set((evento.clientX / window.innerWidth) * 2 - 1)
      y.set((evento.clientY / window.innerHeight) * 2 - 1)
    }
    window.addEventListener('pointermove', mover, { passive: true })
    return () => window.removeEventListener('pointermove', mover)
  }, [x, y])

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[min(90vw,620px)]" style={{ perspective: 1200 }}>
      {/* Anillos orbitales */}
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          aria-hidden
          className="absolute inset-0 rounded-full border border-rojo-500/25"
          style={{ scale: 0.7 + i * 0.15, borderStyle: i === 1 ? 'dashed' : 'solid' }}
          animate={{ rotate: i % 2 ? -360 : 360 }}
          transition={{ duration: 30 + i * 12, repeat: Infinity, ease: 'linear' }}
        >
          <span className="absolute top-1/2 -left-1 size-2 rounded-full bg-rojo-500 shadow-brillo-fuerte" />
        </motion.div>
      ))}
      <div aria-hidden className="absolute inset-[15%] rounded-full bg-rojo-500/25 blur-[90px]" />
      <motion.img
        src={emblemaHd}
        alt="Emblema de EMSERTEC"
        width={900}
        height={646}
        style={{ rotateX: rotX, rotateY: rotY, x: desX }}
        initial={{ opacity: 0, scale: 0.6, rotate: -12 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1], delay: 0.3 }}
        className="absolute inset-0 m-auto w-[78%] animate-flotar drop-shadow-[0_30px_60px_rgb(227_20_28/0.45)]"
      />
    </div>
  )
}

export default function Hero() {
  const [actual, setActual] = useState(0)
  const [direccion, setDireccion] = useState(1)
  const [pausado, setPausado] = useState(false)

  const ir = useCallback((indice, dir) => {
    setDireccion(dir)
    setActual((indice + DIAPOSITIVAS.length) % DIAPOSITIVAS.length)
  }, [])
  const siguiente = useCallback(() => ir(actual + 1, 1), [actual, ir])
  const anterior = () => ir(actual - 1, -1)

  useEffect(() => {
    if (pausado) return undefined
    const temporizador = setTimeout(siguiente, DURACION_MS)
    return () => clearTimeout(temporizador)
  }, [actual, pausado, siguiente])

  const diapositiva = DIAPOSITIVAS[actual]

  return (
    <section
      aria-roledescription="carrusel"
      onPointerEnter={() => setPausado(true)}
      onPointerLeave={() => setPausado(false)}
      className="fondo-cuadricula relative isolate flex min-h-[100svh] items-center overflow-hidden bg-negro-950 pt-20"
    >
      {/* Luces de fondo */}
      <motion.div aria-hidden className="absolute -top-40 -right-40 -z-10 size-[600px] rounded-full bg-rojo-600/20 blur-[140px]" animate={{ scale: [1, 1.2, 1], opacity: [0.6, 1, 0.6] }} transition={{ duration: 8, repeat: Infinity }} />
      <motion.div aria-hidden className="absolute -bottom-60 -left-40 -z-10 size-[500px] rounded-full bg-rojo-700/20 blur-[140px]" animate={{ scale: [1.2, 1, 1.2] }} transition={{ duration: 10, repeat: Infinity }} />
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-negro-950 to-transparent" />

      <div className="contenedor grid items-center gap-6 py-10 lg:grid-cols-[1fr_1.1fr] lg:gap-12">
        <motion.div
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.2}
          onDragEnd={(_, info) => {
            if (info.offset.x < -60) siguiente()
            else if (info.offset.x > 60) anterior()
          }}
          className="relative order-2 lg:order-1"
        >
          <AnimatePresence mode="wait" custom={direccion}>
            <motion.div
              key={actual}
              custom={direccion}
              variants={{
                entrar: (d) => ({ opacity: 0, x: 80 * d }),
                centro: { opacity: 1, x: 0 },
                salir: (d) => ({ opacity: 0, x: -80 * d }),
              }}
              initial="entrar"
              animate="centro"
              exit="salir"
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className="corte-diagonal relative border-l-4 border-rojo-500 bg-negro-900/80 p-6 backdrop-blur-sm sm:p-10"
            >
              <motion.span
                initial={{ opacity: 0, letterSpacing: '0.6em' }}
                animate={{ opacity: 1, letterSpacing: '0.25em' }}
                transition={{ duration: 0.8 }}
                className="mb-4 inline-block font-display text-xs font-bold uppercase text-rojo-400"
              >
                {diapositiva.etiqueta}
              </motion.span>
              <h1 className="text-4xl leading-[0.95] uppercase sm:text-5xl xl:text-6xl">
                <TituloAnimado texto={diapositiva.titulo} retraso={0.1} />
              </h1>
              <motion.p
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.45, duration: 0.6 }}
                className="mt-5 max-w-md text-base text-texto-suave sm:text-lg"
              >
                {diapositiva.texto}
              </motion.p>
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="mt-8 flex flex-wrap gap-3">
                <Boton to={diapositiva.accion.a} tamano="lg">{diapositiva.accion.texto} <ArrowRight className="size-5" /></Boton>
              </motion.div>
            </motion.div>
          </AnimatePresence>

          {/* Controles: flechas + puntos con progreso */}
          <div className="mt-8 flex items-center gap-4">
            <motion.button whileHover={{ x: -4 }} whileTap={{ scale: 0.85 }} onClick={anterior} aria-label="Anterior" className="cursor-pointer text-white/80 hover:text-white">
              <ArrowLeft className="size-6" />
            </motion.button>
            <div className="flex gap-2.5">
              {DIAPOSITIVAS.map((d, i) => (
                <button key={d.titulo} onClick={() => ir(i, i > actual ? 1 : -1)} aria-label={`Ir a la diapositiva ${i + 1}`} aria-current={i === actual} className="relative h-3 cursor-pointer overflow-hidden rounded-full bg-white/20 transition-all duration-500" style={{ width: i === actual ? 48 : 12 }}>
                  {i === actual && (
                    <motion.span
                      key={`${actual}-${pausado}`}
                      className="absolute inset-y-0 left-0 bg-rojo-500"
                      // En pausa la barra queda llena; al reanudar se reinicia junto con el temporizador
                      initial={{ width: pausado ? '100%' : '0%' }}
                      animate={{ width: '100%' }}
                      transition={{ duration: pausado ? 0 : DURACION_MS / 1000, ease: 'linear' }}
                    />
                  )}
                </button>
              ))}
            </div>
            <motion.button whileHover={{ x: 4 }} whileTap={{ scale: 0.85 }} onClick={siguiente} aria-label="Siguiente" className="cursor-pointer text-white/80 hover:text-white">
              <ArrowRight className="size-6" />
            </motion.button>
          </div>
        </motion.div>

        <div className="order-1 lg:order-2">
          <EmblemaInteractivo />
        </div>
      </div>

      <motion.div
        aria-hidden
        className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 text-[10px] uppercase tracking-[0.3em] text-texto-tenue sm:flex"
        animate={{ y: [0, 8, 0] }}
        transition={{ duration: 2, repeat: Infinity }}
      >
        Desliza
        <span className="h-8 w-px bg-gradient-to-b from-rojo-500 to-transparent" />
      </motion.div>
    </section>
  )
}
