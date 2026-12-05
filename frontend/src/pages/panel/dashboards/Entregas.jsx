import { gql } from '@apollo/client'
import { Ban, CalendarX, CheckCircle2, ClipboardList, Clock, PackageCheck, Store, Timer, Truck, UserX } from 'lucide-react'
import { lazy, Suspense } from 'react'

import { useAuth } from '@/auth/contexto'
import BarrasHorizontales from '@/components/panel/BarrasHorizontales'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import EsqueletoDashboard from '@/components/panel/EsqueletoDashboard'
import FiltroPeriodo from '@/components/panel/FiltroPeriodo'
import Pendientes from '@/components/panel/Pendientes'
import Seccion from '@/components/panel/Seccion'
import TarjetaMetrica from '@/components/panel/TarjetaMetrica'
import { useDashboard } from '@/hooks/useDashboard'
import { TIPO_ENTREGA } from '@/utilidades/estados'
import { formatoBs, formatoHoras, formatoPorcentaje } from '@/utilidades/formato'

const GraficoVentas = lazy(() => import('@/components/panel/GraficoVentas'))

const DASHBOARD_ENTREGAS = gql`
  query DashboardEntregas($desde: Date, $hasta: Date, $agrupacion: Agrupacion!) {
    dashboardEntregas(desde: $desde, hasta: $hasta, agrupacion: $agrupacion) {
      pendientes enPreparacion listasParaRetiro enCamino sinRepartidor atrasadas
      entregadas canceladas porcentajeATiempo horasPromedio
      porTipo { tipoEntrega cantidad horasPromedio }
      porRepartidor { nombre cantidad total }
      serie { periodo total cantidad }
    }
  }
`

const PERMISO = 'entregas.view_entrega'
const PENDIENTES = [
  { clave: 'pendientes', texto: 'Pendientes', a: '/panel/entregas?estado=PENDIENTE', icono: ClipboardList, permiso: PERMISO },
  { clave: 'enPreparacion', texto: 'En preparación', a: '/panel/entregas?estado=EN_PREPARACION', icono: PackageCheck, permiso: PERMISO },
  { clave: 'listasParaRetiro', texto: 'Listas para retiro en tienda', a: '/panel/entregas?estado=LISTO_PARA_RETIRO', icono: Store, permiso: PERMISO },
  { clave: 'enCamino', texto: 'En camino', a: '/panel/entregas?estado=DESPACHADO', icono: Truck, permiso: PERMISO },
  { clave: 'atrasadas', texto: 'Atrasadas (pasó la fecha estimada)', icono: CalendarX },
]
const SIN_REPARTIDOR = { clave: 'sinRepartidor', texto: 'Delivery sin repartidor', a: '/panel/entregas?sinRepartidor=1', icono: UserX, permiso: 'entregas.asignar_repartidor' }

const entregas = (n) => `${Math.round(n)} ${Math.round(n) === 1 ? 'entrega' : 'entregas'}`

function DemoraPorTipo({ filas }) {
  if (!filas.length) return <p className="py-8 text-center text-sm text-texto-tenue">Sin entregas en este período</p>
  return (
    <ul className="divide-y divide-white/5">
      {filas.map((f) => (
        <li key={f.tipoEntrega} className="flex items-center justify-between gap-3 py-3 text-sm">
          <span className="min-w-0">
            <span className="block truncate text-texto-suave">{TIPO_ENTREGA[f.tipoEntrega]}</span>
            <span className="text-xs text-texto-tenue">{entregas(f.cantidad)}</span>
          </span>
          <span className="shrink-0 font-display text-lg font-black tabular-nums">{f.horasPromedio === null ? '—' : formatoHoras(f.horasPromedio)}</span>
        </li>
      ))}
    </ul>
  )
}

export default function DashboardEntregas() {
  const { tienePermiso } = useAuth()
  const supervisor = tienePermiso('entregas.asignar_repartidor')
  const { periodo, cambiarPeriodo, datos, actualizando } = useDashboard(DASHBOARD_ENTREGAS, { agrupar: true })
  const d = datos?.dashboardEntregas

  return (
    <>
      <EncabezadoPanel
        titulo="Dashboard de entregas"
        texto={supervisor ? 'Qué entregas están en curso y qué tan rápido llegan a los clientes.' : 'Tus entregas asignadas: las que siguen en curso y las que ya completaste.'}
      >
        <FiltroPeriodo valor={periodo.clave} alCambiar={cambiarPeriodo} id="periodo-entregas" />
      </EncabezadoPanel>

      {!d ? <EsqueletoDashboard /> : (
        <div className={`space-y-6 transition-opacity ${actualizando ? 'opacity-50' : ''}`}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <TarjetaMetrica indice={0} titulo="Entregadas" icono={CheckCircle2} valor={d.entregadas} pie="en el período" />
            <TarjetaMetrica indice={1} titulo="A tiempo" icono={Timer} valor={d.porcentajeATiempo ?? 0} formato={formatoPorcentaje} pie={d.porcentajeATiempo === null ? 'sin fechas estimadas' : 'hasta la fecha estimada'} />
            <TarjetaMetrica indice={2} titulo="Tiempo promedio" icono={Clock} valor={d.horasPromedio ?? 0} formato={formatoHoras} pie="del pedido a la entrega" />
            <TarjetaMetrica indice={3} titulo="Canceladas" icono={Ban} valor={d.canceladas} pie="en el período" />
          </div>

          <Pendientes titulo="En curso" items={supervisor ? [...PENDIENTES, SIN_REPARTIDOR] : PENDIENTES} datos={d} />

          <div className="grid gap-6 xl:grid-cols-3">
            <Seccion titulo="Entregas completadas" className="xl:col-span-2" retraso={0.3}>
              <Suspense fallback={<div className="h-72 animate-pulse bg-negro-800" />}>
                <GraficoVentas serie={d.serie} agrupacion={periodo.agrupacion} campo="cantidad" formato={entregas} detalle={(p) => `${formatoBs(p.total)} en pedidos`} />
              </Suspense>
            </Seccion>
            <Seccion titulo="Tiempo promedio por tipo" retraso={0.35}>
              <DemoraPorTipo filas={d.porTipo} />
            </Seccion>
          </div>

          {supervisor && (
            <Seccion titulo="Entregadas por repartidor" retraso={0.4}>
              <BarrasHorizontales porCantidad unidad="entregas" filas={d.porRepartidor} vacio="Ningún delivery entregado en este período" />
            </Seccion>
          )}
        </div>
      )}
    </>
  )
}
