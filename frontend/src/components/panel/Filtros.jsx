import { AnimatePresence, motion } from 'motion/react'
import { Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { useConEspera } from '@/hooks/useConEspera'

const CAJA = 'h-10 border border-white/10 bg-negro-900 text-sm text-white outline-none transition-colors hover:border-white/20 focus:border-rojo-500'

/** Búsqueda que avisa recién cuando se deja de escribir. */
export function Buscador({ valor = '', alCambiar, placeholder = 'Buscar…', className = '' }) {
  const [texto, setTexto] = useState(valor)
  const enEspera = useConEspera(texto, 400)
  useEffect(() => {
    if (enEspera !== valor) alCambiar(enEspera)
    // Solo cuando cambia lo escrito (no cuando el padre cambia `valor`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enEspera])
  return (
    <label className={`group relative flex min-w-0 items-center ${className}`}>
      <Search className="pointer-events-none absolute left-3 size-4 text-texto-tenue transition-colors group-focus-within:text-rojo-400" />
      <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={placeholder} aria-label={placeholder} className={`${CAJA} w-full pr-9 pl-9`} />
      <AnimatePresence>
        {texto && (
          <motion.button initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} type="button" onClick={() => setTexto('')} aria-label="Limpiar búsqueda" className="absolute right-2 grid size-6 cursor-pointer place-items-center rounded-full text-texto-tenue hover:bg-white/10 hover:text-white">
            <X className="size-3.5" />
          </motion.button>
        )}
      </AnimatePresence>
    </label>
  )
}

/** Lista desplegable de filtro. opciones: { VALOR: 'Texto' } o [[valor, texto]]. */
export function Selector({ etiqueta, valor = '', alCambiar, opciones, todos = 'Todos', className = '' }) {
  const lista = Array.isArray(opciones) ? opciones : Object.entries(opciones).map(([v, t]) => [v, typeof t === 'string' ? t : t.texto])
  return (
    <select value={valor} onChange={(e) => alCambiar(e.target.value)} aria-label={etiqueta} className={`${CAJA} cursor-pointer px-3 ${valor ? 'border-rojo-500/50' : ''} ${className}`}>
      {todos !== null && <option value="">{etiqueta}: {todos}</option>}
      {lista.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
    </select>
  )
}

/** Rango de fechas (desde / hasta) para los filtros de los listados. */
export function RangoFechas({ desde = '', hasta = '', alCambiar }) {
  return (
    <div className="flex items-center gap-1">
      <input type="date" value={desde} max={hasta || undefined} onChange={(e) => alCambiar({ desde: e.target.value })} aria-label="Desde" className={`${CAJA} px-2 [color-scheme:dark]`} />
      <span className="text-texto-tenue">–</span>
      <input type="date" value={hasta} min={desde || undefined} onChange={(e) => alCambiar({ hasta: e.target.value })} aria-label="Hasta" className={`${CAJA} px-2 [color-scheme:dark]`} />
    </div>
  )
}

/** Pestañas con la marca roja deslizándose bajo la elegida (y un contador opcional). */
export function Pestanas({ opciones, valor, alCambiar, id }) {
  return (
    <div role="tablist" className="mb-5 flex gap-1 overflow-x-auto border-b border-white/10 [scrollbar-width:none]">
      {opciones.map((o) => (
        <button key={o.valor} role="tab" aria-selected={valor === o.valor} onClick={() => alCambiar(o.valor)} className="relative flex shrink-0 cursor-pointer items-center gap-2 px-4 py-3">
          <span className={`font-display text-xs font-bold uppercase tracking-widest transition-colors ${valor === o.valor ? 'text-white' : 'text-texto-tenue hover:text-white'}`}>{o.texto}</span>
          {o.contador > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-rojo-500 px-1.5 text-[10px] font-black">{o.contador}</span>}
          {valor === o.valor && <motion.span layoutId={`pestana-${id}`} className="absolute inset-x-0 bottom-0 h-0.5 bg-rojo-500 shadow-brillo" />}
        </button>
      ))}
    </div>
  )
}
