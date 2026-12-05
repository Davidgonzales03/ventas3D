import { gql } from '@apollo/client'
import { Ban, Coins, Repeat, UserPlus } from 'lucide-react'

import BarrasHorizontales from '@/components/panel/BarrasHorizontales'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import EsqueletoDashboard from '@/components/panel/EsqueletoDashboard'
import FiltroPeriodo from '@/components/panel/FiltroPeriodo'
import Seccion from '@/components/panel/Seccion'
import TarjetaMetrica from '@/components/panel/TarjetaMetrica'
import { useDashboard } from '@/hooks/useDashboard'
import { ESTADO_PAGO, METODO_PAGO } from '@/utilidades/estados'
import { formatoBs, formatoPorcentaje } from '@/utilidades/formato'

const DASHBOARD_CLIENTES = gql`
  query DashboardClientes($desde: Date, $hasta: Date) {
    dashboardClientes(desde: $desde, hasta: $hasta) {
      clientesTotal clientesNuevos variacionNuevos compradores recurrentes totalCobrado reembolsado pedidosCancelados montoCancelado
      mejoresClientes { nombre cantidad total }
      porDepartamento { nombre cantidad total }
      pagosPorEstado { estado cantidad total }
      porMetodo { metodo cantidad total }
    }
  }
`

/** Pagos rechazados sobre los ya revisados (verificados + rechazados) del período. */
function tasaRechazo(pagos) {
  const contar = (estado) => pagos.find((p) => p.estado === estado)?.cantidad ?? 0
  const revisados = contar('VERIFICADO') + contar('RECHAZADO')
  return revisados ? (contar('RECHAZADO') / revisados) * 100 : null
}

export default function DashboardClientes() {
  const { periodo, cambiarPeriodo, datos, actualizando } = useDashboard(DASHBOARD_CLIENTES)
  const d = datos?.dashboardClientes
  const rechazo = d && tasaRechazo(d.pagosPorEstado)

  return (
    <>
      <EncabezadoPanel titulo="Dashboard de clientes y pagos" texto="Quiénes compran, desde dónde y cómo pagan.">
        <FiltroPeriodo valor={periodo.clave} alCambiar={cambiarPeriodo} id="periodo-clientes" />
      </EncabezadoPanel>

      {!d ? <EsqueletoDashboard /> : (
        <div className={`space-y-6 transition-opacity ${actualizando ? 'opacity-50' : ''}`}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <TarjetaMetrica indice={0} titulo="Clientes nuevos" icono={UserPlus} valor={d.clientesNuevos} variacion={d.variacionNuevos} pie={`de ${d.clientesTotal} registrados`} />
            <TarjetaMetrica indice={1} titulo="Compraron" icono={Repeat} valor={d.compradores} pie={`${d.recurrentes} compraron 2 veces o más`} />
            <TarjetaMetrica indice={2} titulo="Total cobrado" icono={Coins} valor={d.totalCobrado} formato={formatoBs} pie={Number(d.reembolsado) ? `pagos verificados · −${formatoBs(d.reembolsado)} reembolsado` : 'pagos verificados'} />
            <TarjetaMetrica indice={3} titulo="Pedidos cancelados" icono={Ban} valor={d.pedidosCancelados} pie={`${formatoBs(d.montoCancelado)} que no se concretaron`} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Seccion titulo="Mejores clientes" retraso={0.2}>
              <BarrasHorizontales unidad="pedidos" filas={d.mejoresClientes} />
            </Seccion>
            <Seccion titulo="Ventas por departamento" retraso={0.25}>
              <BarrasHorizontales filas={d.porDepartamento} />
            </Seccion>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Seccion titulo="Cobrado por método" retraso={0.3}>
              <BarrasHorizontales unidad="pagos" filas={d.porMetodo.map((m) => ({ ...m, nombre: METODO_PAGO[m.metodo] }))} />
            </Seccion>
            <Seccion
              titulo="Pagos recibidos por estado"
              retraso={0.35}
              acciones={rechazo !== null && <span className="text-xs text-texto-suave">Rechazados: <strong className="text-white">{formatoPorcentaje(rechazo)}</strong> de los revisados</span>}
            >
              <BarrasHorizontales porCantidad unidad="pagos" filas={d.pagosPorEstado.map((p) => ({ ...p, nombre: ESTADO_PAGO[p.estado].texto }))} />
            </Seccion>
          </div>
        </div>
      )}
    </>
  )
}
