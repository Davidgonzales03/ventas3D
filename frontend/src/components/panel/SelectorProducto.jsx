import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'
import { AnimatePresence, motion } from 'motion/react'
import { Search } from 'lucide-react'
import { useState } from 'react'

import emblema from '@/assets/marca/emblema.webp'
import { useConEspera } from '@/hooks/useConEspera'
import { formatoBs } from '@/utilidades/formato'

const BUSCAR = gql`
  query BuscarProductoPanel($busqueda: String) {
    productos(filtro: { busqueda: $busqueda }, orden: NOMBRE, incluirInactivos: true, pagination: { limit: 8 }) {
      results { id codigo nombre imagenUrl precioCompra precioVenta stockTotal }
    }
  }
`

/** Buscador de productos con lista desplegable (nombre, código y stock). `alElegir(producto)`. */
export default function SelectorProducto({ producto, alElegir, placeholder = 'Buscar producto…' }) {
  const [texto, setTexto] = useState('')
  const [abierto, setAbierto] = useState(false)
  const busqueda = useConEspera(texto, 300)
  const { data, loading } = useQuery(BUSCAR, { variables: { busqueda: busqueda || null }, skip: !abierto })
  const resultados = data?.productos.results ?? []

  function elegir(p) {
    alElegir(p)
    setTexto('')
    setAbierto(false)
  }

  return (
    <div className="relative min-w-0">
      <label className="group flex h-11 items-center gap-2 border border-white/10 bg-negro-950 px-3 focus-within:border-rojo-500">
        <Search className="size-4 shrink-0 text-texto-tenue group-focus-within:text-rojo-400" />
        <input
          value={abierto ? texto : producto ? `${producto.codigo} · ${producto.nombre}` : ''}
          onChange={(e) => { setTexto(e.target.value); setAbierto(true) }}
          onFocus={() => setAbierto(true)}
          onBlur={() => setTimeout(() => setAbierto(false), 150)}
          placeholder={producto ? `${producto.codigo} · ${producto.nombre}` : placeholder}
          aria-label="Producto"
          className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-texto-tenue"
        />
      </label>
      <AnimatePresence>
        {abierto && (
          <motion.ul
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto border border-rojo-500/30 bg-negro-900 shadow-2xl"
          >
            {loading && !resultados.length && <li className="px-3 py-3 text-sm text-texto-tenue">Buscando…</li>}
            {!loading && !resultados.length && <li className="px-3 py-3 text-sm text-texto-tenue">Sin resultados.</li>}
            {resultados.map((p) => (
              <li key={p.id}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => elegir(p)} className="flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left hover:bg-rojo-500/10">
                  <img src={p.imagenUrl || emblema} alt="" className={`size-9 shrink-0 bg-negro-800 ${p.imagenUrl ? 'object-cover' : 'object-contain p-1 opacity-30'}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{p.nombre}</span>
                    <span className="text-xs text-texto-tenue">{p.codigo} · stock {p.stockTotal} · {formatoBs(p.precioVenta)}</span>
                  </span>
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}
