import { motion } from 'motion/react'
import { Check } from 'lucide-react'

function Grupo({ titulo, children }) {
  return (
    <fieldset className="border-b border-white/5 py-5 first:pt-0">
      <legend className="mb-3 font-display text-xs font-bold uppercase tracking-[0.2em] text-texto-suave">{titulo}</legend>
      {children}
    </fieldset>
  )
}

function Casilla({ marcada, alCambiar, children, cantidad }) {
  return (
    <label className="group flex cursor-pointer items-center gap-3 py-1.5 text-sm text-texto-suave transition-colors hover:text-white">
      <input type="checkbox" checked={marcada} onChange={alCambiar} className="peer sr-only" />
      <span className={`grid size-5 shrink-0 place-items-center border transition-all duration-200 peer-focus-visible:outline-2 peer-focus-visible:outline-rojo-400 ${marcada ? 'border-rojo-500 bg-rojo-500 shadow-brillo' : 'border-white/25 group-hover:border-rojo-500/60'}`}>
        <motion.span initial={false} animate={{ scale: marcada ? 1 : 0, rotate: marcada ? 0 : -90 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }}>
          <Check className="size-3.5 text-white" strokeWidth={3} />
        </motion.span>
      </span>
      <span className="flex-1">{children}</span>
      {cantidad !== undefined && <span className="text-xs text-texto-tenue">{cantidad}</span>}
    </label>
  )
}

function Interruptor({ activo, alCambiar, children }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-2 text-sm text-texto-suave hover:text-white">
      {children}
      <input type="checkbox" checked={activo} onChange={alCambiar} className="peer sr-only" />
      <span className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-rojo-400 ${activo ? 'justify-end bg-rojo-500 shadow-brillo' : 'justify-start bg-negro-600'}`}>
        <motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 30 }} className="size-5 rounded-full bg-white" />
      </span>
    </label>
  )
}

/**
 * Panel de filtros (barra lateral en escritorio, cajón en celular).
 * `filtros` y `cambiar` vienen de la URL del catálogo.
 */
export default function Filtros({ filtros, cambiar, categorias, marcas }) {
  const alternarMarca = (id) => {
    const actuales = new Set(filtros.marcas)
    if (actuales.has(id)) actuales.delete(id)
    else actuales.add(id)
    cambiar({ marca: [...actuales].join(',') || null })
  }

  // Solo lo que tiene productos (más lo ya elegido, para poder quitarlo)
  const categoriasConProductos = categorias.filter((c) => c.cantidadProductos > 0 || filtros.categoria === c.slug)
  const marcasConProductos = marcas.filter((m) => m.cantidadProductos > 0 || filtros.marcas.includes(m.id))

  return (
    <div>
      <Grupo titulo="Categoría">
        <Casilla marcada={!filtros.categoria} alCambiar={() => cambiar({ categoria: null })}>Todas</Casilla>
        {categoriasConProductos.map((c) => (
          <Casilla key={c.id} marcada={filtros.categoria === c.slug} alCambiar={() => cambiar({ categoria: filtros.categoria === c.slug ? null : c.slug })} cantidad={c.cantidadProductos}>
            {c.nombre}
          </Casilla>
        ))}
      </Grupo>

      <Grupo titulo="Marca">
        <div className="max-h-56 overflow-y-auto pr-1" data-lenis-prevent>
          {marcasConProductos.map((m) => (
            <Casilla key={m.id} marcada={filtros.marcas.includes(m.id)} alCambiar={() => alternarMarca(m.id)} cantidad={m.cantidadProductos}>{m.nombre}</Casilla>
          ))}
        </div>
      </Grupo>

      <Grupo titulo="Precio (Bs)">
        <div className="flex items-center gap-2">
          {[['min', 'Mínimo'], ['max', 'Máximo']].map(([clave, etiqueta]) => (
            <input
              key={`${clave}-${filtros[clave] ?? ''}`} // se reinicia si la URL cambia (p. ej. "limpiar filtros")
              type="number"
              min="0"
              inputMode="numeric"
              placeholder={etiqueta}
              aria-label={`Precio ${etiqueta.toLowerCase()}`}
              defaultValue={filtros[clave] ?? ''}
              onBlur={(e) => cambiar({ [clave]: e.target.value || null })}
              onKeyDown={(e) => e.key === 'Enter' && cambiar({ [clave]: e.currentTarget.value || null })}
              className="h-10 w-full border border-white/10 bg-negro-900 px-3 text-sm outline-none transition-colors focus:border-rojo-500"
            />
          ))}
        </div>
      </Grupo>

      <Grupo titulo="Mostrar">
        <Interruptor activo={filtros.con3d} alCambiar={() => cambiar({ con3d: filtros.con3d ? null : '1' })}>Solo con vista 3D</Interruptor>
        <Interruptor activo={filtros.disponibles} alCambiar={() => cambiar({ disponibles: filtros.disponibles ? null : '1' })}>Solo disponibles</Interruptor>
      </Grupo>
    </div>
  )
}
