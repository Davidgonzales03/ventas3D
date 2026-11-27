import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'
import { AnimatePresence, motion } from 'motion/react'
import { PackageSearch, Search, SlidersHorizontal, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'

import EncabezadoPagina from '@/components/layout/EncabezadoPagina'
import TarjetaProducto, { CAMPOS_TARJETA } from '@/components/producto/TarjetaProducto'
import Boton from '@/components/ui/Boton'
import Cajon from '@/components/ui/Cajon'
import Paginacion from '@/components/ui/Paginacion'
import { irArriba } from '@/hooks/useScrollSuave'
import { ORDENES } from '@/utilidades/catalogo'

import Filtros from './Filtros'

const POR_PAGINA = 12

const OPCIONES_FILTRO = gql`
  query OpcionesCatalogo {
    categorias { id nombre slug cantidadProductos }
    marcas { id nombre cantidadProductos }
  }
`

const PRODUCTOS = gql`
  query Catalogo($filtro: FiltroProducto, $orden: OrdenProducto!, $pagination: OffsetPaginationInput) {
    productos(filtro: $filtro, orden: $orden, pagination: $pagination) {
      totalCount
      results { ${CAMPOS_TARJETA} }
    }
  }
`

/** Lee los filtros desde la URL (?q=&categoria=&marca=1,2&min=&max=&con3d=1&disponibles=1&orden=&pagina=) */
function useFiltrosUrl() {
  const [parametros, setParametros] = useSearchParams()
  const filtros = useMemo(() => ({
    q: parametros.get('q') ?? '',
    categoria: parametros.get('categoria'),
    marcas: parametros.get('marca')?.split(',').filter(Boolean) ?? [],
    min: parametros.get('min'),
    max: parametros.get('max'),
    con3d: parametros.get('con3d') === '1',
    disponibles: parametros.get('disponibles') === '1',
    orden: parametros.get('orden') ?? 'RECIENTES',
    pagina: Math.max(1, Number(parametros.get('pagina')) || 1),
  }), [parametros])

  /** Cambia uno o más parámetros; null los quita. Volver a la página 1 salvo que se cambie la página. */
  const cambiar = useCallback((cambios) => {
    setParametros((actuales) => {
      const nuevos = new URLSearchParams(actuales)
      Object.entries(cambios).forEach(([clave, valor]) => (valor === null || valor === '' ? nuevos.delete(clave) : nuevos.set(clave, valor)))
      if (!('pagina' in cambios)) nuevos.delete('pagina')
      return nuevos
    }, { replace: !('pagina' in cambios) })
  }, [setParametros])
  const limpiar = useCallback(() => setParametros({}), [setParametros])
  return { filtros, cambiar, limpiar }
}

function Buscador({ valor, alBuscar }) {
  const [texto, setTexto] = useState(valor)
  // Si la URL cambia desde fuera (p. ej. "limpiar filtros"), el campo se actualiza sin perder el foco al escribir
  const [valorPrevio, setValorPrevio] = useState(valor)
  if (valor !== valorPrevio) {
    setValorPrevio(valor)
    if (valor !== texto.trim()) setTexto(valor)
  }
  // Búsqueda con espera (debounce): consulta 350 ms después de dejar de escribir
  useEffect(() => {
    if (texto.trim() === valor) return undefined
    const temporizador = setTimeout(() => alBuscar(texto.trim() || null), 350)
    return () => clearTimeout(temporizador)
  }, [texto, valor, alBuscar])

  return (
    <div className="group relative flex-1">
      <Search className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-texto-tenue transition-colors group-focus-within:text-rojo-400" />
      <input
        type="search"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Buscar por nombre, marca o código…"
        aria-label="Buscar productos"
        className="h-12 w-full border border-white/10 bg-negro-900 pr-4 pl-12 text-sm outline-none transition-colors focus:border-rojo-500"
      />
      <span aria-hidden className="absolute inset-x-0 -bottom-px mx-auto h-0.5 w-0 bg-rojo-500 transition-all duration-500 group-focus-within:w-full" />
    </div>
  )
}

function Chip({ children, alQuitar }) {
  return (
    <motion.button
      layout
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.6 }}
      whileHover={{ scale: 1.05 }}
      onClick={alQuitar}
      className="flex cursor-pointer items-center gap-1.5 border border-rojo-500/40 bg-rojo-500/10 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-rojo-300 hover:bg-rojo-500/20"
    >
      {children} <X className="size-3.5" />
    </motion.button>
  )
}

export default function Catalogo() {
  const { filtros, cambiar, limpiar } = useFiltrosUrl()
  const buscar = useCallback((q) => cambiar({ q }), [cambiar])
  const [cajonAbierto, setCajonAbierto] = useState(false)
  const { data: opciones } = useQuery(OPCIONES_FILTRO)
  const categorias = opciones?.categorias ?? []
  const marcas = opciones?.marcas ?? []

  const filtroApi = {
    busqueda: filtros.q || null,
    categoriaSlug: filtros.categoria,
    marcaIds: filtros.marcas.length ? filtros.marcas : null,
    precioMin: filtros.min,
    precioMax: filtros.max,
    conModelo3d: filtros.con3d || null,
    soloDisponibles: filtros.disponibles,
  }
  const { data, loading, previousData } = useQuery(PRODUCTOS, {
    variables: { filtro: filtroApi, orden: filtros.orden, pagination: { offset: (filtros.pagina - 1) * POR_PAGINA, limit: POR_PAGINA } },
  })
  // Mientras llega la nueva página se siguen mostrando los resultados anteriores (sin parpadeo)
  const resultado = (data ?? previousData)?.productos
  const productos = resultado?.results ?? []
  const totalPaginas = Math.ceil((resultado?.totalCount ?? 0) / POR_PAGINA)

  const chips = [
    filtros.q && { clave: 'q', texto: `“${filtros.q}”` },
    filtros.categoria && { clave: 'categoria', texto: categorias.find((c) => c.slug === filtros.categoria)?.nombre ?? filtros.categoria },
    ...filtros.marcas.map((id) => ({ clave: `marca-${id}`, texto: marcas.find((m) => m.id === id)?.nombre ?? 'Marca', quitar: () => cambiar({ marca: filtros.marcas.filter((m) => m !== id).join(',') || null }) })),
    filtros.min && { clave: 'min', texto: `Desde Bs ${filtros.min}` },
    filtros.max && { clave: 'max', texto: `Hasta Bs ${filtros.max}` },
    filtros.con3d && { clave: 'con3d', texto: 'Con 3D' },
    filtros.disponibles && { clave: 'disponibles', texto: 'Disponibles' },
  ].filter(Boolean)

  const cambiarPagina = (pagina) => {
    cambiar({ pagina: pagina > 1 ? String(pagina) : null })
    irArriba()
  }

  const panelFiltros = <Filtros filtros={filtros} cambiar={cambiar} categorias={categorias} marcas={marcas} />

  return (
    <>
      <EncabezadoPagina etiqueta="Catálogo" titulo="Todos los productos" texto="Encuentra tu próximo equipo. Los productos con la etiqueta 3D se pueden girar y explorar." />

      <div className="contenedor py-8 sm:py-10">
        <div className="flex flex-col gap-3 sm:flex-row">
          <Buscador valor={filtros.q} alBuscar={buscar} />
          <div className="flex gap-3">
            <select
              value={filtros.orden}
              onChange={(e) => cambiar({ orden: e.target.value === 'RECIENTES' ? null : e.target.value })}
              aria-label="Ordenar por"
              className="h-12 flex-1 cursor-pointer border border-white/10 bg-negro-900 px-4 text-sm outline-none focus:border-rojo-500 sm:w-48 sm:flex-none"
            >
              {ORDENES.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
            </select>
            <Boton variante="oscuro" className="lg:hidden" onClick={() => setCajonAbierto(true)}>
              <SlidersHorizontal className="size-4" /> Filtros {chips.length > 0 && <span className="grid size-5 place-items-center rounded-full bg-rojo-500 text-[10px]">{chips.length}</span>}
            </Boton>
          </div>
        </div>

        <div className="mt-4 flex min-h-8 flex-wrap items-center gap-2">
          <AnimatePresence mode="popLayout">
            {chips.map((chip) => (
              <Chip key={chip.clave} alQuitar={chip.quitar ?? (() => cambiar({ [chip.clave]: null }))}>{chip.texto}</Chip>
            ))}
          </AnimatePresence>
          {chips.length > 1 && (
            <button onClick={limpiar} className="cursor-pointer text-xs text-texto-tenue underline-offset-4 hover:text-white hover:underline">Limpiar filtros</button>
          )}
        </div>

        <div className="mt-6 grid gap-8 lg:grid-cols-[260px_1fr]">
          <aside className="hidden lg:block">
            <div className="sticky top-28">{panelFiltros}</div>
          </aside>

          <section aria-live="polite">
            <p className="mb-4 text-sm text-texto-tenue">
              {resultado ? `${resultado.totalCount} producto${resultado.totalCount === 1 ? '' : 's'}` : 'Buscando…'}
            </p>

            {!resultado && loading ? (
              <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-3">
                {Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-[3/4] animate-pulse bg-negro-850" />)}
              </div>
            ) : productos.length === 0 ? (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="corte-diagonal border border-dashed border-white/10 bg-negro-900 p-12 text-center">
                <motion.div animate={{ rotate: [0, -10, 10, 0] }} transition={{ duration: 2, repeat: Infinity }} className="mx-auto w-fit"><PackageSearch className="size-12 text-rojo-500" /></motion.div>
                <p className="mt-4 font-display text-xl font-bold uppercase">Sin resultados</p>
                <p className="mt-1 text-sm text-texto-suave">Prueba con otra búsqueda o quita algunos filtros.</p>
                <Boton variante="contorno" className="mt-6" onClick={limpiar}>Limpiar filtros</Boton>
              </motion.div>
            ) : (
              <motion.div layout className={`grid grid-cols-2 gap-3 transition-opacity sm:gap-5 xl:grid-cols-3 ${loading ? 'opacity-50' : ''}`}>
                <AnimatePresence mode="popLayout">
                  {productos.map((producto, i) => (
                    <motion.div
                      key={producto.id}
                      layout
                      initial={{ opacity: 0, y: 30, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1, transition: { delay: i * 0.04, ease: [0.16, 1, 0.3, 1], duration: 0.5 } }}
                      exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
                    >
                      <TarjetaProducto producto={producto} />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </motion.div>
            )}

            <Paginacion actual={filtros.pagina} total={totalPaginas} alCambiar={cambiarPagina} />
          </section>
        </div>
      </div>

      <Cajon
        abierto={cajonAbierto}
        alCerrar={() => setCajonAbierto(false)}
        titulo="Filtros"
        pie={<Boton className="w-full" onClick={() => setCajonAbierto(false)}>Ver {resultado?.totalCount ?? ''} productos</Boton>}
      >
        {panelFiltros}
      </Cajon>
    </>
  )
}
