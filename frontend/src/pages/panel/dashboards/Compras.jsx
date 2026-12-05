import { gql } from '@apollo/client'
import { motion } from 'motion/react'
import { Boxes, Building2, Receipt, ShoppingBag } from 'lucide-react'
import { lazy, Suspense } from 'react'

import BarrasHorizontales from '@/components/panel/BarrasHorizontales'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import EsqueletoDashboard from '@/components/panel/EsqueletoDashboard'
import FiltroPeriodo from '@/components/panel/FiltroPeriodo'
import NumeroAnimado from '@/components/panel/NumeroAnimado'
import Seccion from '@/components/panel/Seccion'
import TarjetaMetrica from '@/components/panel/TarjetaMetrica'
import { useDashboard } from '@/hooks/useDashboard'
import { formatoBs } from '@/utilidades/formato'

const GraficoComprasVentas = lazy(() => import('@/components/panel/GraficoComprasVentas'))

const DASHBOARD_COMPRAS = gql`
  query DashboardCompras($desde: Date, $hasta: Date, $agrupacion: Agrupacion!) {
    dashboardCompras(desde: $desde, hasta: $hasta, agrupacion: $agrupacion) {
      totalCompras cantidadCompras compraPromedio variacionTotal unidadesCompradas proveedores anuladas totalVentas
      serie { periodo compras ventas }
      porProveedor { nombre cantidad total }
      masComprados { nombre cantidad total }
    }
  }
`

/** Cuánto se compró por cada Bs 100 vendidos en el período. */
function Relacion({ compras, ventas }) {
  const porCien = Number(ventas) ? (Number(compras) / Number(ventas)) * 100 : null
  return (
    <div className="flex h-full flex-col justify-center py-4">
      {porCien === null ? (
        <p className="text-center text-sm text-texto-tenue">Sin ventas en este período</p>
      ) : (
        <>
          <p className="font-display text-4xl font-black"><NumeroAnimado valor={porCien} formato={formatoBs} /></p>
          <p className="mt-2 text-sm text-texto-suave">comprados por cada Bs 100 vendidos</p>
          <div className="mt-6 space-y-2 text-sm">
            <p className="flex justify-between gap-3"><span className="text-texto-tenue">Vendido</span><span className="font-semibold tabular-nums">{formatoBs(ventas)}</span></p>
            <p className="flex justify-between gap-3"><span className="text-texto-tenue">Comprado</span><span className="font-semibold tabular-nums">{formatoBs(compras)}</span></p>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/5">
            <motion.div initial={{ width: 0 }} animate={{ width: `${Math.min(porCien, 100)}%` }} transition={{ duration: 0.9 }} className="h-full rounded-full bg-[#3b82f6]" />
          </div>
        </>
      )}
    </div>
  )
}

export default function DashboardCompras() {
  const { periodo, cambiarPeriodo, datos, actualizando } = useDashboard(DASHBOARD_COMPRAS, { agrupar: true })
  const d = datos?.dashboardCompras

  return (
    <>
      <EncabezadoPanel titulo="Dashboard de compras" texto="Cuánto se compra a los proveedores y cómo se compara con lo que se vende.">
        <FiltroPeriodo valor={periodo.clave} alCambiar={cambiarPeriodo} id="periodo-compras" />
      </EncabezadoPanel>

      {!d ? <EsqueletoDashboard /> : (
        <div className={`space-y-6 transition-opacity ${actualizando ? 'opacity-50' : ''}`}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <TarjetaMetrica indice={0} titulo="Total comprado" icono={ShoppingBag} valor={d.totalCompras} formato={formatoBs} variacion={d.variacionTotal} pie={d.variacionTotal === null ? 'sin período anterior' : 'vs. período anterior'} />
            <TarjetaMetrica indice={1} titulo="Compras" icono={Building2} valor={d.cantidadCompras} pie={`a ${d.proveedores} ${d.proveedores === 1 ? 'proveedor' : 'proveedores'}`} />
            <TarjetaMetrica indice={2} titulo="Compra promedio" icono={Receipt} valor={d.compraPromedio} formato={formatoBs} pie="por nota de compra" />
            <TarjetaMetrica indice={3} titulo="Unidades compradas" icono={Boxes} valor={d.unidadesCompradas} pie={d.anuladas ? `${d.anuladas} ${d.anuladas === 1 ? 'compra anulada' : 'compras anuladas'}` : 'ninguna compra anulada'} />
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            <Seccion titulo="Compras y ventas en Bs" className="xl:col-span-2" retraso={0.2}>
              <Suspense fallback={<div className="h-80 animate-pulse bg-negro-800" />}>
                <GraficoComprasVentas serie={d.serie} agrupacion={periodo.agrupacion} />
              </Suspense>
            </Seccion>
            <Seccion titulo="Compras frente a ventas" retraso={0.25}>
              <Relacion compras={d.totalCompras} ventas={d.totalVentas} />
            </Seccion>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Seccion titulo="Por proveedor" retraso={0.3}>
              <BarrasHorizontales unidad="compras" filas={d.porProveedor} />
            </Seccion>
            <Seccion titulo="Productos más comprados" retraso={0.35}>
              <BarrasHorizontales unidad="unidades" filas={d.masComprados} />
            </Seccion>
          </div>
        </div>
      )}
    </>
  )
}
