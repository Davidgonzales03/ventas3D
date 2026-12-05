import { motion } from 'motion/react'

import { formatoBs } from '@/utilidades/formato'

/**
 * Ranking en barras horizontales (una sola serie, rojo de marca): el nombre y el valor van escritos,
 * así que se lee sin depender del color. `filas`: [{ nombre, total, cantidad }]
 * `porCantidad`: el largo de la barra sigue la cantidad (p. ej. ranking por unidades vendidas) en vez del monto;
 * si además las filas no traen `total`, solo se muestra la cantidad.
 */
export default function BarrasHorizontales({ filas, vacio = 'Sin datos en este período', unidad = 'ventas', porCantidad = false }) {
  if (!filas.length) return <p className="py-8 text-center text-sm text-texto-tenue">{vacio}</p>
  const medida = (f) => Number(porCantidad ? f.cantidad : f.total)
  const maximo = Math.max(...filas.map(medida), 1)
  return (
    <ul className="space-y-3.5">
      {filas.map((fila, i) => (
        <li key={fila.nombre} className="group" title={fila.total === undefined ? `${fila.nombre}: ${fila.cantidad} ${unidad}` : `${fila.nombre}: ${formatoBs(fila.total)} · ${fila.cantidad} ${unidad}`}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-texto-suave transition-colors group-hover:text-white">{fila.nombre}</span>
            <span className="shrink-0 font-semibold tabular-nums">{porCantidad ? `${fila.cantidad} ${unidad}` : formatoBs(fila.total)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/5">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${(medida(fila) / maximo) * 100}%` }}
              transition={{ delay: 0.1 + i * 0.06, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
              className="h-full rounded-full bg-rojo-500 transition-[filter] group-hover:brightness-125 group-hover:shadow-brillo"
            />
          </div>
          {!(porCantidad && fila.total === undefined) && (
            <p className="mt-1 text-[11px] text-texto-tenue">{porCantidad ? formatoBs(fila.total) : `${fila.cantidad} ${unidad}`}</p>
          )}
        </li>
      ))}
    </ul>
  )
}
