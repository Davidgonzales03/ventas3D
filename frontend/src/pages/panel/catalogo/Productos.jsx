import { gql } from '@apollo/client'
import { useMutation, useQuery } from '@apollo/client/react'
import { Box, Plus, Star } from 'lucide-react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import emblema from '@/assets/marca/emblema.webp'
import { useAuth } from '@/auth/contexto'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import { Buscador, Selector } from '@/components/panel/Filtros'
import Interruptor from '@/components/panel/Interruptor'
import Tabla from '@/components/panel/Tabla'
import Boton from '@/components/ui/Boton'
import { POR_PAGINA, useFiltrosURL } from '@/panel/useFiltrosURL'
import { mensajeError } from '@/utilidades/errores'
import { formatoBs } from '@/utilidades/formato'

const PRODUCTOS = gql`
  query ProductosPanel($filtro: FiltroProducto, $orden: OrdenProducto!, $pagination: OffsetPaginationInput) {
    productos(filtro: $filtro, orden: $orden, incluirInactivos: true, pagination: $pagination) {
      totalCount
      results {
        id codigo nombre precioVenta estado destacado esPreventa stockTotal imagenUrl
        categoria { id nombre } marca { id nombre } modelo3d { id }
      }
    }
    categorias(incluirInactivas: true) { id nombre }
  }
`
const CAMBIAR = gql`mutation CambiarProducto($id: ID!, $datos: ActualizarProductoInput!) { actualizarProducto(id: $id, datos: $datos) { id estado destacado } }`

const ORDENES = { RECIENTES: 'Más recientes', NOMBRE: 'Nombre', PRECIO_MENOR: 'Precio menor', PRECIO_MAYOR: 'Precio mayor' }
const EXTRAS = { CON_3D: 'Con modelo 3D', SIN_3D: 'Sin modelo 3D', PREVENTA: 'En preventa', DESTACADO: 'Destacados' }

function filtroDesdeURL(filtros) {
  return {
    ...(filtros.busqueda && { busqueda: filtros.busqueda }),
    ...(filtros.categoriaId && { categoriaId: filtros.categoriaId }),
    ...(filtros.estado && { estado: filtros.estado }),
    ...(filtros.extra === 'CON_3D' && { conModelo3d: true }),
    ...(filtros.extra === 'SIN_3D' && { conModelo3d: false }),
    ...(filtros.extra === 'PREVENTA' && { esPreventa: true }),
    ...(filtros.extra === 'DESTACADO' && { destacado: true }),
  }
}

export default function Productos() {
  const navigate = useNavigate()
  const { tienePermiso } = useAuth()
  const [filtros, cambiar, pagina] = useFiltrosURL({ orden: 'RECIENTES' })
  const { data, previousData, loading } = useQuery(PRODUCTOS, {
    variables: { filtro: filtroDesdeURL(filtros), orden: filtros.orden, pagination: { offset: (pagina - 1) * POR_PAGINA, limit: POR_PAGINA } },
    fetchPolicy: 'cache-and-network',
  })
  const [actualizar] = useMutation(CAMBIAR)
  const datos = data ?? previousData
  const puedeEditar = tienePermiso('catalogo.change_producto')

  async function cambiarCampo(producto, datosNuevos, mensaje) {
    try {
      await actualizar({ variables: { id: producto.id, datos: datosNuevos } })
      toast.success(mensaje)
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  const columnas = [
    {
      titulo: 'Producto',
      principal: true,
      className: 'min-w-64',
      celda: (p) => (
        <span className="flex items-center gap-3">
          <span className="relative size-12 shrink-0 overflow-hidden bg-negro-800">
            <img src={p.imagenUrl || emblema} alt="" className={`size-full ${p.imagenUrl ? 'object-cover' : 'object-contain p-2 opacity-30'}`} />
            {p.modelo3d && <span title="Tiene modelo 3D" className="absolute right-0 bottom-0 grid size-5 place-items-center bg-rojo-500 text-white"><Box className="size-3" /></span>}
          </span>
          <span className="min-w-0">
            <b className="line-clamp-1">{p.nombre}</b>
            <span className="text-xs text-texto-tenue">{p.codigo} · {p.marca.nombre}{p.esPreventa && <span className="ml-1 text-violet-300">· preventa</span>}</span>
          </span>
        </span>
      ),
    },
    { titulo: 'Categoría', celda: (p) => <span className="text-texto-suave">{p.categoria.nombre}</span> },
    { titulo: 'Precio', className: 'text-right', celda: (p) => <span className="font-semibold tabular-nums">{formatoBs(p.precioVenta)}</span> },
    { titulo: 'Stock', className: 'text-right', celda: (p) => <span className={`tabular-nums ${p.stockTotal === 0 ? 'text-rojo-300' : ''}`}>{p.stockTotal}</span> },
    {
      titulo: 'Destacado',
      celda: (p) => (
        <button
          disabled={!puedeEditar}
          onClick={(e) => { e.stopPropagation(); cambiarCampo(p, { destacado: !p.destacado }, p.destacado ? 'Ya no aparece como destacado' : 'Ahora aparece en el inicio') }}
          aria-label={p.destacado ? 'Quitar de destacados' : 'Marcar como destacado'}
          className="grid size-8 cursor-pointer place-items-center transition-transform hover:scale-125 active:scale-90 disabled:cursor-default"
        >
          <Star className={`size-5 transition-colors ${p.destacado ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_6px_rgb(251_191_36/0.6)]' : 'text-texto-tenue'}`} />
        </button>
      ),
    },
    {
      titulo: 'Activo',
      celda: (p) => (
        <Interruptor
          chico
          activo={p.estado === 'ACTIVO'}
          deshabilitado={!puedeEditar}
          etiqueta={`Activar ${p.nombre}`}
          alCambiar={(v) => cambiarCampo(p, { estado: v ? 'ACTIVO' : 'INACTIVO' }, v ? 'Visible en la tienda' : 'Oculto de la tienda')}
        />
      ),
    },
  ]

  return (
    <>
      <EncabezadoPanel titulo="Productos" texto="El catálogo de la tienda: datos, fotos y modelo 3D de cada producto.">
        {tienePermiso('catalogo.add_producto') && <Boton to="/panel/productos/nuevo"><Plus className="size-4" /> Nuevo producto</Boton>}
      </EncabezadoPanel>
      <div className="mb-5 flex flex-wrap gap-2">
        <Buscador valor={filtros.busqueda} alCambiar={(busqueda) => cambiar({ busqueda })} placeholder="Nombre, código o modelo…" className="w-full sm:w-72" />
        <Selector etiqueta="Categoría" valor={filtros.categoriaId} alCambiar={(categoriaId) => cambiar({ categoriaId })} opciones={(datos?.categorias ?? []).map((c) => [c.id, c.nombre])} todos="Todas" />
        <Selector etiqueta="Estado" valor={filtros.estado} alCambiar={(estado) => cambiar({ estado })} opciones={{ ACTIVO: 'Activos', INACTIVO: 'Inactivos' }} />
        <Selector etiqueta="Ver" valor={filtros.extra} alCambiar={(extra) => cambiar({ extra })} opciones={EXTRAS} />
        <Selector etiqueta="Orden" valor={filtros.orden} alCambiar={(orden) => cambiar({ orden })} opciones={ORDENES} todos={null} />
      </div>
      <Tabla
        columnas={columnas}
        filas={datos?.productos.results}
        cargando={loading}
        alAbrir={(p) => navigate(`/panel/productos/${p.id}`)}
        total={datos?.productos.totalCount}
        pagina={pagina}
        alCambiarPagina={(p) => cambiar({ pagina: p })}
      />
    </>
  )
}
