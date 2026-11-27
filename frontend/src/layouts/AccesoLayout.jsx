import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { ArrowLeft, QrCode, Rotate3d, Truck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'

import emblemaHd from '@/assets/marca/emblema-hd.webp'
import { SoloInvitados } from '@/auth/Guardias'
import PaginaCongelada from '@/components/layout/PaginaCongelada'
import Logo from '@/components/marca/Logo'

const MENSAJES = [
  { icono: Rotate3d, titulo: 'Mira cada producto en 3D', texto: 'Gira y acerca antes de comprar.' },
  { icono: Truck, titulo: 'Envíos a toda Bolivia', texto: 'Delivery en Santa Cruz y transportadora a los 9 departamentos.' },
  { icono: QrCode, titulo: 'Paga como prefieras', texto: 'QR o efectivo al recibir o retirar en tienda.' },
]

function PanelVisual() {
  const [indice, setIndice] = useState(0)
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rotY = useSpring(useTransform(x, [-1, 1], [-15, 15]), { stiffness: 70, damping: 14 })
  const rotX = useSpring(useTransform(y, [-1, 1], [12, -12]), { stiffness: 70, damping: 14 })

  useEffect(() => {
    const temporizador = setInterval(() => setIndice((i) => (i + 1) % MENSAJES.length), 4000)
    return () => clearInterval(temporizador)
  }, [])

  const mensaje = MENSAJES[indice]
  const Icono = mensaje.icono

  return (
    <div
      onPointerMove={(evento) => {
        const caja = evento.currentTarget.getBoundingClientRect()
        x.set(((evento.clientX - caja.left) / caja.width) * 2 - 1)
        y.set(((evento.clientY - caja.top) / caja.height) * 2 - 1)
      }}
      className="fondo-cuadricula relative hidden h-full flex-col justify-between overflow-hidden bg-negro-900 p-12 lg:flex"
      style={{ clipPath: 'polygon(0 0, 100% 0, 88% 100%, 0 100%)' }}
    >
      <motion.div aria-hidden className="absolute top-1/4 left-1/4 size-[480px] rounded-full bg-rojo-600/25 blur-[120px]" animate={{ scale: [1, 1.25, 1] }} transition={{ duration: 7, repeat: Infinity }} />
      <Logo className="relative" />

      <div className="relative mx-auto w-[70%] max-w-md" style={{ perspective: 1000 }}>
        {[0, 1].map((i) => (
          <motion.div key={i} aria-hidden className="absolute inset-[-12%] rounded-full border border-rojo-500/25" style={{ borderStyle: i ? 'dashed' : 'solid', scale: 1 + i * 0.15 }} animate={{ rotate: i ? -360 : 360 }} transition={{ duration: 25 + i * 10, repeat: Infinity, ease: 'linear' }} />
        ))}
        <motion.img
          src={emblemaHd}
          alt=""
          style={{ rotateX: rotX, rotateY: rotY }}
          initial={{ opacity: 0, scale: 0.7 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full animate-flotar drop-shadow-[0_30px_60px_rgb(227_20_28/0.45)]"
        />
      </div>

      <div className="relative h-24 max-w-sm">
        <AnimatePresence mode="wait">
          <motion.div
            key={indice}
            initial={{ opacity: 0, y: 20, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -20, filter: 'blur(6px)' }}
            transition={{ duration: 0.5 }}
            className="flex gap-4"
          >
            <span className="grid size-12 shrink-0 place-items-center bg-rojo-500 text-white shadow-brillo"><Icono className="size-6" /></span>
            <div>
              <p className="font-display text-xl font-black uppercase">{mensaje.titulo}</p>
              <p className="text-sm text-texto-suave">{mensaje.texto}</p>
            </div>
          </motion.div>
        </AnimatePresence>
        <div className="mt-4 flex gap-2">
          {MENSAJES.map((m, i) => (
            <span key={m.titulo} className={`h-1 rounded-full transition-all duration-500 ${i === indice ? 'w-8 bg-rojo-500' : 'w-3 bg-white/20'}`} />
          ))}
        </div>
      </div>
    </div>
  )
}

export default function AccesoLayout() {
  const { pathname } = useLocation()
  return (
    <SoloInvitados>
      <div className="grid min-h-dvh bg-negro-950 lg:grid-cols-2">
        <PanelVisual />
        <div className="relative flex flex-col">
          <header className="flex items-center justify-between p-4 sm:p-6">
            <Logo className="lg:invisible" />
            <Link to="/" className="group flex items-center gap-2 text-sm text-texto-suave transition-colors hover:text-white">
              <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-1" /> Volver a la tienda
            </Link>
          </header>
          <div className="flex flex-1 items-center justify-center px-4 pb-10 sm:px-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={pathname}
                initial={{ opacity: 0, x: 40, filter: 'blur(4px)' }}
                animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, x: -40, filter: 'blur(4px)' }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="w-full max-w-md"
              >
                <PaginaCongelada />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </SoloInvitados>
  )
}
