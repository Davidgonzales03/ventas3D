import { motion } from 'motion/react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

/** Números de página con "…" cuando hay muchas: 1 … 4 5 6 … 12 */
function paginasVisibles(actual, total) {
  const paginas = new Set([1, total, actual - 1, actual, actual + 1])
  const lista = [...paginas].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b)
  return lista.flatMap((p, i) => (i > 0 && p - lista[i - 1] > 1 ? ['…', p] : [p]))
}

function Flecha({ destino, total, alCambiar, etiqueta, children }) {
  return (
    <motion.button
      whileHover={{ scale: 1.1 }}
      whileTap={{ scale: 0.85 }}
      disabled={destino < 1 || destino > total}
      onClick={() => alCambiar(destino)}
      aria-label={etiqueta}
      className="grid size-10 cursor-pointer place-items-center border border-white/10 text-white transition-colors hover:border-rojo-500 disabled:cursor-not-allowed disabled:opacity-30"
    >
      {children}
    </motion.button>
  )
}

export default function Paginacion({ actual, total, alCambiar, className = 'mt-12' }) {
  if (total <= 1) return null
  return (
    <nav aria-label="Paginación" className={`flex items-center justify-center gap-2 ${className}`}>
      <Flecha destino={actual - 1} total={total} alCambiar={alCambiar} etiqueta="Página anterior"><ChevronLeft className="size-4" /></Flecha>
      {paginasVisibles(actual, total).map((p, i) =>
        p === '…' ? (
          <span key={`e${i}`} className="px-1 text-texto-tenue">…</span>
        ) : (
          <button
            key={p}
            onClick={() => alCambiar(p)}
            aria-current={p === actual ? 'page' : undefined}
            className="relative grid size-10 cursor-pointer place-items-center font-display text-sm font-bold"
          >
            {p === actual && <motion.span layoutId="pagina-activa" className="absolute inset-0 bg-rojo-500 shadow-brillo" transition={{ type: 'spring', stiffness: 400, damping: 30 }} />}
            <span className={`relative ${p === actual ? 'text-white' : 'text-texto-suave hover:text-white'}`}>{p}</span>
          </button>
        ),
      )}
      <Flecha destino={actual + 1} total={total} alCambiar={alCambiar} etiqueta="Página siguiente"><ChevronRight className="size-4" /></Flecha>
    </nav>
  )
}
