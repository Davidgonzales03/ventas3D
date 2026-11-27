import { motion } from 'motion/react'
import { Clock, MapPin, MessageCircle } from 'lucide-react'
import { Link } from 'react-router'

import { Aparecer } from '@/components/animacion/Aparecer'
import Logo from '@/components/marca/Logo'

const ANIO = new Date().getFullYear()

const COLUMNAS = [
  {
    titulo: 'Tienda',
    enlaces: [
      { a: '/catalogo', texto: 'Todos los productos' },
      { a: '/preventa', texto: 'Preventas' },
      { a: '/carrito', texto: 'Mi carrito' },
    ],
  },
  {
    titulo: 'Ayuda',
    enlaces: [
      { a: '/envios', texto: 'Envíos y tarifas' },
      { a: '/mi-cuenta', texto: 'Seguimiento de pedidos' },
      { a: '/ingresar', texto: 'Ingresar / Crear cuenta' },
    ],
  },
]

export default function Footer() {
  return (
    <footer className="relative mt-24 overflow-hidden border-t border-white/5 bg-negro-900">
      {/* Línea roja que recorre el borde */}
      <div aria-hidden className="absolute inset-x-0 top-0 h-px overflow-hidden">
        <div className="h-full w-1/3 animate-barrido bg-gradient-to-r from-transparent via-rojo-500 to-transparent" />
      </div>

      <div className="contenedor grid gap-12 py-16 sm:grid-cols-2 lg:grid-cols-4">
        <Aparecer className="sm:col-span-2 lg:col-span-1">
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-texto-suave">
            Computadoras, componentes y periféricos. Mira cada producto en 3D antes de comprarlo.
          </p>
        </Aparecer>

        {COLUMNAS.map((columna, i) => (
          <Aparecer key={columna.titulo} retraso={0.1 * (i + 1)}>
            <h3 className="mb-4 text-sm uppercase tracking-widest text-white">{columna.titulo}</h3>
            <ul className="space-y-2.5">
              {columna.enlaces.map((enlace) => (
                <li key={enlace.a}>
                  <Link to={enlace.a} className="group inline-flex items-center gap-2 text-sm text-texto-suave transition-colors hover:text-white">
                    <span className="h-px w-0 bg-rojo-500 transition-all duration-300 group-hover:w-4" />
                    {enlace.texto}
                  </Link>
                </li>
              ))}
            </ul>
          </Aparecer>
        ))}

        <Aparecer retraso={0.3}>
          <h3 className="mb-4 text-sm uppercase tracking-widest text-white">Contacto</h3>
          <ul className="space-y-3 text-sm text-texto-suave">
            <li className="flex gap-3"><MapPin className="size-4 shrink-0 text-rojo-500" /> 4to anillo, Santa Cruz de la Sierra, Bolivia</li>
            <li className="flex gap-3"><Clock className="size-4 shrink-0 text-rojo-500" /> Lunes a sábado, 9:00 a 19:00</li>
            <li className="flex gap-3"><MessageCircle className="size-4 shrink-0 text-rojo-500" /> Atención por WhatsApp</li>
          </ul>
        </Aparecer>
      </div>

      <div className="border-t border-white/5">
        <div className="contenedor flex flex-col items-center justify-between gap-2 py-6 text-xs text-texto-tenue sm:flex-row">
          <p>© {ANIO} EMSERTEC. Todos los derechos reservados.</p>
          <motion.p whileHover={{ letterSpacing: '0.2em', color: '#ff3434' }} className="cursor-default uppercase tracking-widest">
            Tecnología que se ve en 3D
          </motion.p>
        </div>
      </div>
    </footer>
  )
}
