import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'
import { X } from 'lucide-react'
import { useNavigate } from 'react-router'

import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import { Buscador, RangoFechas, Selector } from '@/components/panel/Filtros'
import Tabla from '@/components/panel/Tabla'
import Insignia from '@/components/ui/Insignia'
import { filtroParaBackend, POR_PAGINA, useFiltrosURL } from '@/panel/useFiltrosURL'
import { ESTADO_PAGO_VENTA, ESTADO_VENTA, fechaHora, METODO_PAGO, TIPO_ENTREGA } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

const VENTAS = gql`
  query Ventas($filtro: FiltroVenta, $pagination: OffsetPaginationInput) {
    ventas(filtro: $filtro, pagination: $pagination) {
      totalCount
      results {
        id codigo fechaVenta estado estadoPago metodoPago montoTotal
        cliente { id nombre apellido }
        entrega { id tipoEntrega }
      }
    }
  }
`

const COLUMNAS = [
  { titulo: 'Pedido', principal: true, celda: (v) => <span className="font-display font-bold">{v.codigo}</span> },
  { titulo: 'Cliente', celda: (v) => `${v.cliente.nombre} ${v.cliente.apellido}` },
  { titulo: 'Fecha', celda: (v) => <span className="text-texto-suave">{fechaHora(v.fechaVenta)}</span> },
  { titulo: 'Entrega', celda: (v) => <span className="text-texto-suave">{v.entrega ? TIPO_ENTREGA[v.entrega.tipoEntrega] : '—'}</span> },
  { titulo: 'Total', className: 'text-right', celda: (v) => <span className="font-semibold tabular-nums">{formatoBs(v.montoTotal)}</span> },
  { titulo: 'Pago', celda: (v) => <span className="flex flex-col items-start gap-1"><Insignia estado={ESTADO_PAGO_VENTA[v.estadoPago]} /><span className="text-[11px] text-texto-tenue">{METODO_PAGO[v.metodoPago]}</span></span> },
  { titulo: 'Estado', celda: (v) => <Insignia estado={ESTADO_VENTA[v.estado]} pulso={['PENDIENTE', 'CONFIRMADA'].includes(v.estado)} /> },
]

export default function Pedidos() {
  const navigate = useNavigate()
  const [filtros, cambiar, pagina] = useFiltrosURL()
  const { data, previousData, loading } = useQuery(VENTAS, {
    variables: {
      filtro: filtroParaBackend(filtros, ['busqueda', 'estado', 'estadoPago', 'metodoPago', 'desde', 'hasta', 'clienteId']),
      pagination: { offset: (pagina - 1) * POR_PAGINA, limit: POR_PAGINA },
    },
    fetchPolicy: 'cache-and-network',
    pollInterval: 30000,
  })
  const datos = data ?? previousData

  return (
    <>
      <EncabezadoPanel titulo="Pedidos" texto="Todos los pedidos de la tienda en línea, del más reciente al más antiguo." />
      <div className="mb-5 flex flex-wrap gap-2">
        <Buscador valor={filtros.busqueda} alCambiar={(busqueda) => cambiar({ busqueda })} placeholder="Código, cliente o CI…" className="w-full sm:w-72" />
        <Selector etiqueta="Estado" valor={filtros.estado} alCambiar={(estado) => cambiar({ estado })} opciones={ESTADO_VENTA} />
        <Selector etiqueta="Pago" valor={filtros.estadoPago} alCambiar={(estadoPago) => cambiar({ estadoPago })} opciones={ESTADO_PAGO_VENTA} />
        <Selector etiqueta="Método" valor={filtros.metodoPago} alCambiar={(metodoPago) => cambiar({ metodoPago })} opciones={METODO_PAGO} />
        <RangoFechas desde={filtros.desde} hasta={filtros.hasta} alCambiar={cambiar} />
        {filtros.clienteId && (
          <button onClick={() => cambiar({ clienteId: '' })} className="flex h-10 cursor-pointer items-center gap-2 border border-rojo-500 bg-rojo-500/15 px-3 text-sm">
            Solo un cliente{datos?.ventas.results[0] && `: ${datos.ventas.results[0].cliente.nombre}`} <X className="size-4" />
          </button>
        )}
      </div>
      <Tabla
        columnas={COLUMNAS}
        filas={datos?.ventas.results}
        cargando={loading}
        alAbrir={(v) => navigate(`/panel/pedidos/${v.id}`)}
        total={datos?.ventas.totalCount}
        pagina={pagina}
        alCambiarPagina={(p) => cambiar({ pagina: p })}
      />
    </>
  )
}
