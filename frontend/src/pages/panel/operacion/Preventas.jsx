import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'
import { useNavigate } from 'react-router'

import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import { RangoFechas, Selector } from '@/components/panel/Filtros'
import Tabla from '@/components/panel/Tabla'
import Insignia from '@/components/ui/Insignia'
import { filtroParaBackend, POR_PAGINA, useFiltrosURL } from '@/panel/useFiltrosURL'
import { ESTADO_PREVENTA, fechaCorta, fechaHora } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

const PREVENTAS = gql`
  query Preventas($filtro: FiltroPreventa, $pagination: OffsetPaginationInput) {
    preventas(filtro: $filtro, pagination: $pagination) {
      totalCount
      results {
        id codigo fechaReserva fechaEstimada estado montoTotal
        cliente { id nombre apellido }
        detalles { id cantidad producto { id nombre } }
      }
    }
  }
`

const COLUMNAS = [
  { titulo: 'Reserva', principal: true, celda: (p) => <span className="font-display font-bold">{p.codigo}</span> },
  { titulo: 'Cliente', celda: (p) => `${p.cliente.nombre} ${p.cliente.apellido}` },
  { titulo: 'Producto', className: 'max-w-72', celda: (p) => <span className="line-clamp-1">{p.detalles[0]?.cantidad} × {p.detalles[0]?.producto.nombre}</span> },
  { titulo: 'Reservada', celda: (p) => <span className="text-texto-suave">{fechaHora(p.fechaReserva)}</span> },
  { titulo: 'Llega', celda: (p) => <span className="text-texto-suave">{p.fechaEstimada ? fechaCorta(`${p.fechaEstimada}T00:00:00`) : '—'}</span> },
  { titulo: 'Total', className: 'text-right', celda: (p) => <span className="font-semibold tabular-nums">{formatoBs(p.montoTotal)}</span> },
  { titulo: 'Estado', celda: (p) => <Insignia estado={ESTADO_PREVENTA[p.estado]} pulso={p.estado === 'CONFIRMADA'} /> },
]

export default function Preventas() {
  const navigate = useNavigate()
  const [filtros, cambiar, pagina] = useFiltrosURL()
  const { data, previousData, loading } = useQuery(PREVENTAS, {
    variables: { filtro: filtroParaBackend(filtros, ['estado', 'desde', 'hasta']), pagination: { offset: (pagina - 1) * POR_PAGINA, limit: POR_PAGINA } },
    fetchPolicy: 'cache-and-network',
  })
  const datos = data ?? previousData

  return (
    <>
      <EncabezadoPanel titulo="Preventas" texto="Reservas pagadas por adelantado. Cuando llegue el producto, conviértelas en pedido." />
      <div className="mb-5 flex flex-wrap gap-2">
        <Selector etiqueta="Estado" valor={filtros.estado} alCambiar={(estado) => cambiar({ estado })} opciones={ESTADO_PREVENTA} />
        <RangoFechas desde={filtros.desde} hasta={filtros.hasta} alCambiar={cambiar} />
      </div>
      <Tabla
        columnas={COLUMNAS}
        filas={datos?.preventas.results}
        cargando={loading}
        alAbrir={(p) => navigate(`/panel/preventas/${p.id}`)}
        total={datos?.preventas.totalCount}
        pagina={pagina}
        alCambiarPagina={(p) => cambiar({ pagina: p })}
      />
    </>
  )
}
