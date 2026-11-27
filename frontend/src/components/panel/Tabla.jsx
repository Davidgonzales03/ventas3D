import { AnimatePresence, motion } from 'motion/react'
import { ChevronRight, Inbox } from 'lucide-react'

import Paginacion from '@/components/ui/Paginacion'
import { POR_PAGINA } from '@/panel/useFiltrosURL'

/**
 * Tabla del panel. En pantallas chicas cada fila se convierte en una tarjeta (título de columna + valor).
 * columnas: [{ titulo, celda: (fila) => nodo, className, principal }]; `principal` va como encabezado de la tarjeta.
 */
export default function Tabla({ columnas, filas, cargando, alAbrir, vacio = 'No hay registros con estos filtros.', total, pagina, alCambiarPagina }) {
  const principal = columnas.find((c) => c.principal) ?? columnas[0]
  const secundarias = columnas.filter((c) => c !== principal)
  const paginas = total ? Math.ceil(total / POR_PAGINA) : 0

  if (cargando && !filas) {
    return <div className="space-y-2">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-14 animate-pulse bg-negro-850" style={{ animationDelay: `${i * 80}ms` }} />)}</div>
  }
  if (!filas?.length) {
    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="grid place-items-center gap-3 border border-dashed border-white/10 py-16 text-center">
        <motion.span animate={{ y: [0, -6, 0] }} transition={{ duration: 2.4, repeat: Infinity }}><Inbox className="size-10 text-texto-tenue" /></motion.span>
        <p className="text-sm text-texto-suave">{vacio}</p>
      </motion.div>
    )
  }

  const fila = (registro, i, hijos, clase) => (
    <motion.tr
      key={registro.id}
      layout
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0 }}
      transition={{ delay: Math.min(i, 12) * 0.025 }}
      onClick={alAbrir ? () => alAbrir(registro) : undefined}
      className={clase}
    >
      {hijos}
    </motion.tr>
  )

  return (
    <div className={`transition-opacity ${cargando ? 'opacity-60' : ''}`}>
      {/* Escritorio */}
      <div className="hidden overflow-x-auto border border-white/5 bg-negro-900 md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-white/5 text-[11px] uppercase tracking-widest text-texto-tenue">
              {columnas.map((c) => <th key={c.titulo} className={`px-4 py-3 font-semibold whitespace-nowrap ${c.className ?? ''}`}>{c.titulo}</th>)}
              {alAbrir && <th className="w-8" />}
            </tr>
          </thead>
          <tbody>
            <AnimatePresence initial={false}>
              {filas.map((registro, i) => fila(
                registro,
                i,
                <>
                  {columnas.map((c) => <td key={c.titulo} className={`px-4 py-3 ${c.className ?? ''}`}>{c.celda(registro)}</td>)}
                  {alAbrir && <td className="pr-3"><ChevronRight className="size-4 text-texto-tenue transition-transform group-hover:translate-x-1 group-hover:text-rojo-400" /></td>}
                </>,
                `group border-b border-white/5 last:border-0 transition-colors hover:bg-white/[0.03] ${alAbrir ? 'cursor-pointer' : ''}`,
              ))}
            </AnimatePresence>
          </tbody>
        </table>
      </div>

      {/* Celular: tarjetas */}
      <ul className="space-y-2 md:hidden">
        {filas.map((registro, i) => (
          <motion.li
            key={registro.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(i, 10) * 0.03 }}
            onClick={alAbrir ? () => alAbrir(registro) : undefined}
            className={`corte-diagonal border border-white/5 bg-negro-850 p-4 active:border-rojo-500/50 ${alAbrir ? 'cursor-pointer' : ''}`}
          >
            <div className="mb-2 flex items-center justify-between gap-2 font-semibold">{principal.celda(registro)}{alAbrir && <ChevronRight className="size-4 shrink-0 text-texto-tenue" />}</div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
              {secundarias.map((c) => (
                <div key={c.titulo} className="min-w-0">
                  <dt className="text-[10px] uppercase tracking-widest text-texto-tenue">{c.titulo}</dt>
                  <dd className="truncate">{c.celda(registro)}</dd>
                </div>
              ))}
            </dl>
          </motion.li>
        ))}
      </ul>

      {total !== undefined && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-texto-tenue">{total} {total === 1 ? 'registro' : 'registros'}</p>
          <Paginacion actual={pagina} total={paginas} alCambiar={alCambiarPagina} className="" />
        </div>
      )}
    </div>
  )
}
