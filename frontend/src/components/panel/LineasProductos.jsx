import { AnimatePresence, motion } from 'motion/react'
import { Plus, Trash2 } from 'lucide-react'

import SelectorProducto from '@/components/panel/SelectorProducto'
import { lineaNueva } from '@/panel/lineas'
import Boton from '@/components/ui/Boton'
import { formatoBs } from '@/utilidades/formato'

const CAJA = 'h-11 border border-white/10 bg-negro-950 px-3 text-sm text-white outline-none focus:border-rojo-500'

/**
 * Editor de líneas producto + almacén + cantidad (y precio unitario en compras).
 * `lineas` es una lista de lineaNueva() (panel/lineas.js); `alCambiar(lineas)`.
 */
export default function LineasProductos({ lineas, alCambiar, almacenes, conPrecio = false }) {
  const cambiar = (clave, cambios) => alCambiar(lineas.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)))

  return (
    <div className="space-y-3">
      <AnimatePresence initial={false}>
        {lineas.map((linea, i) => (
          <motion.div
            key={linea.clave}
            layout
            initial={{ opacity: 0, y: -10, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, x: 40, height: 0 }}
            className="border border-white/10 bg-negro-900 p-3"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="font-display text-xs font-bold text-texto-tenue">LÍNEA {i + 1}</span>
              {lineas.length > 1 && (
                <button type="button" onClick={() => alCambiar(lineas.filter((l) => l.clave !== linea.clave))} aria-label="Quitar línea" className="grid size-7 cursor-pointer place-items-center text-texto-tenue hover:text-rojo-300"><Trash2 className="size-4" /></button>
              )}
            </div>
            <SelectorProducto
              producto={linea.producto}
              alElegir={(p) => cambiar(linea.clave, { producto: p, ...(conPrecio && !linea.precio && p.precioCompra && { precio: p.precioCompra }) })}
            />
            <div className={`mt-2 grid gap-2 ${conPrecio ? 'grid-cols-[1fr_80px_110px]' : 'grid-cols-[1fr_90px]'}`}>
              <select value={linea.almacenId} onChange={(e) => cambiar(linea.clave, { almacenId: e.target.value })} aria-label="Almacén" className={`${CAJA} min-w-0 cursor-pointer`}>
                <option value="">Almacén…</option>
                {almacenes.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
              </select>
              <input type="number" min="1" value={linea.cantidad} onChange={(e) => cambiar(linea.clave, { cantidad: e.target.value })} aria-label="Cantidad" placeholder="Cant." className={`${CAJA} min-w-0 text-right`} />
              {conPrecio && <input type="number" min="0" step="0.01" value={linea.precio} onChange={(e) => cambiar(linea.clave, { precio: e.target.value })} aria-label="Precio unitario" placeholder="Bs c/u" className={`${CAJA} min-w-0 text-right`} />}
            </div>
            {conPrecio && Number(linea.cantidad) > 0 && Number(linea.precio) > 0 && (
              <p className="mt-2 text-right text-xs text-texto-suave">Subtotal: <b className="text-white">{formatoBs(Number(linea.cantidad) * Number(linea.precio))}</b></p>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
      <Boton type="button" variante="contorno" tamano="sm" onClick={() => alCambiar([...lineas, lineaNueva(lineas.at(-1)?.almacenId)])} className="w-full"><Plus className="size-4" /> Agregar línea</Boton>
    </div>
  )
}
