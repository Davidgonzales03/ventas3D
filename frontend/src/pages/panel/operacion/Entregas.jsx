import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'
import { useNavigate } from 'react-router'

import { useAuth } from '@/auth/contexto'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import { RangoFechas, Selector } from '@/components/panel/Filtros'
import Tabla from '@/components/panel/Tabla'
import Insignia from '@/components/ui/Insignia'
import { POR_PAGINA, useFiltrosURL } from '@/panel/useFiltrosURL'
import { DEPARTAMENTOS } from '@/utilidades/catalogo'
import { ESTADO_ENTREGA, TIPO_ENTREGA } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

const ENTREGAS = gql`
  query Entregas($filtro: FiltroEntrega, $pagination: OffsetPaginationInput) {
    entregas(filtro: $filtro, pagination: $pagination) {
      totalCount
      results {
        id codigoVenta tipoEntrega estado fechaEstimada montoACobrar
        nombreReceptor direccionEnvio ciudadEnvio departamentoEnvio
        repartidor { id nombreCompleto }
      }
    }
  }
`

const COLUMNAS = [
  { titulo: 'Pedido', principal: true, celda: (e) => <span className="font-display font-bold">{e.codigoVenta}</span> },
  { titulo: 'Tipo', celda: (e) => TIPO_ENTREGA[e.tipoEntrega] },
  {
    titulo: 'Destino',
    className: 'max-w-64',
    celda: (e) => <span className="line-clamp-2 text-texto-suave">{e.tipoEntrega === 'RETIRO_TIENDA' ? 'Tienda' : e.tipoEntrega === 'ENVIO_DEPARTAMENTAL' ? `${e.ciudadEnvio}, ${DEPARTAMENTOS[e.departamentoEnvio]}` : e.direccionEnvio}</span>,
  },
  { titulo: 'Recibe', celda: (e) => e.nombreReceptor },
  { titulo: 'Repartidor', celda: (e) => (e.repartidor ? e.repartidor.nombreCompleto : e.tipoEntrega === 'DOMICILIO_CIUDAD' ? <span className="text-amber-300">Sin asignar</span> : '—') },
  { titulo: 'Llega', celda: (e) => <span className="text-texto-suave">{e.fechaEstimada ? new Date(`${e.fechaEstimada}T00:00:00`).toLocaleDateString('es-BO', { day: 'numeric', month: 'short' }) : '—'}</span> },
  { titulo: 'Cobrar', className: 'text-right', celda: (e) => (Number(e.montoACobrar) ? <span className="font-semibold text-amber-300 tabular-nums">{formatoBs(e.montoACobrar)}</span> : <span className="text-texto-tenue">—</span>) },
  { titulo: 'Estado', celda: (e) => <Insignia estado={ESTADO_ENTREGA[e.estado]} pulso={e.estado === 'DESPACHADO'} /> },
]

export default function Entregas() {
  const navigate = useNavigate()
  const { tienePermiso } = useAuth()
  const supervisor = tienePermiso('entregas.asignar_repartidor')
  const [filtros, cambiar, pagina] = useFiltrosURL()
  const filtro = {
    ...(filtros.estado && { estado: filtros.estado }),
    ...(filtros.tipoEntrega && { tipoEntrega: filtros.tipoEntrega }),
    ...(filtros.desde && { desde: filtros.desde }),
    ...(filtros.hasta && { hasta: filtros.hasta }),
    sinRepartidor: filtros.sinRepartidor === '1',
  }
  const { data, previousData, loading } = useQuery(ENTREGAS, {
    variables: { filtro, pagination: { offset: (pagina - 1) * POR_PAGINA, limit: POR_PAGINA } },
    fetchPolicy: 'cache-and-network',
    pollInterval: 30000,
  })
  const datos = data ?? previousData

  return (
    <>
      <EncabezadoPanel
        titulo={supervisor ? 'Entregas' : 'Mis entregas'}
        texto={supervisor ? 'Asigna repartidores, despacha y confirma las entregas.' : 'Los pedidos que te asignaron, los más próximos primero.'}
      />
      <div className="mb-5 flex flex-wrap gap-2">
        <Selector etiqueta="Estado" valor={filtros.estado} alCambiar={(estado) => cambiar({ estado })} opciones={ESTADO_ENTREGA} />
        <Selector etiqueta="Tipo" valor={filtros.tipoEntrega} alCambiar={(tipoEntrega) => cambiar({ tipoEntrega })} opciones={TIPO_ENTREGA} />
        {supervisor && (
          <button
            onClick={() => cambiar({ sinRepartidor: filtros.sinRepartidor === '1' ? '' : '1' })}
            aria-pressed={filtros.sinRepartidor === '1'}
            className={`h-10 cursor-pointer border px-3 text-sm transition-colors ${filtros.sinRepartidor === '1' ? 'border-rojo-500 bg-rojo-500/15 text-white' : 'border-white/10 text-texto-suave hover:border-white/25'}`}
          >
            Sin repartidor
          </button>
        )}
        <RangoFechas desde={filtros.desde} hasta={filtros.hasta} alCambiar={cambiar} />
      </div>
      <Tabla
        columnas={COLUMNAS}
        filas={datos?.entregas.results}
        cargando={loading}
        alAbrir={(e) => navigate(`/panel/entregas/${e.id}`)}
        vacio={supervisor ? undefined : 'No tienes entregas asignadas por ahora.'}
        total={datos?.entregas.totalCount}
        pagina={pagina}
        alCambiarPagina={(p) => cambiar({ pagina: p })}
      />
    </>
  )
}
