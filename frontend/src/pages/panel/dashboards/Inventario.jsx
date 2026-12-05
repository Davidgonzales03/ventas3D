import { gql } from '@apollo/client'
import { AlertTriangle, Boxes, Coins, PackageX, Snail, Wallet } from 'lucide-react'
import { Link } from 'react-router'

import { useAuth } from '@/auth/contexto'
import BarrasHorizontales from '@/components/panel/BarrasHorizontales'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import EsqueletoDashboard from '@/components/panel/EsqueletoDashboard'
import FiltroPeriodo from '@/components/panel/FiltroPeriodo'
import Pendientes from '@/components/panel/Pendientes'
import Seccion from '@/components/panel/Seccion'
import TarjetaMetrica from '@/components/panel/TarjetaMetrica'
import { useDashboard } from '@/hooks/useDashboard'
import { formatoBs } from '@/utilidades/formato'

const DASHBOARD_INVENTARIO = gql`
  query DashboardInventario($desde: Date, $hasta: Date) {
    dashboardInventario(desde: $desde, hasta: $hasta) {
      unidadesEnStock valorVenta valorCosto productosSinCosto productosActivos productosAgotados productosStockBajo
      productosInmoviles valorInmovil unidadesCompradas unidadesIngresadas unidadesVendidas unidadesEgresadas
      stockPorCategoria { nombre cantidad total }
      alertas { almacen stockActual stockMinimo producto { id codigo nombre } }
    }
  }
`

const PENDIENTES = [
  { clave: 'productosStockBajo', texto: 'Productos con stock bajo', a: '/panel/stock?alerta=1', icono: AlertTriangle, permiso: 'inventario.view_controlproducto' },
  { clave: 'productosAgotados', texto: 'Productos agotados', a: '/panel/stock', icono: PackageX, permiso: 'inventario.view_controlproducto' },
  { clave: 'productosInmoviles', texto: 'Con stock y sin ventas en el período', icono: Snail },
]

const CATEGORIAS_VISIBLES = 7

/** Las categorías con más valor y el resto sumado en "Otras categorías", para que la lista no crezca sin fin. */
function principales(filas) {
  if (filas.length <= CATEGORIAS_VISIBLES + 1) return filas
  const resto = filas.slice(CATEGORIAS_VISIBLES)
  return [
    ...filas.slice(0, CATEGORIAS_VISIBLES),
    {
      nombre: `Otras ${resto.length} categorías`,
      cantidad: resto.reduce((suma, f) => suma + f.cantidad, 0),
      total: resto.reduce((suma, f) => suma + Number(f.total), 0),
    },
  ]
}

function Alertas({ alertas }) {
  const { tienePermiso } = useAuth()
  if (!alertas.length) return <p className="py-8 text-center text-sm text-texto-tenue">Ningún producto está en su mínimo</p>
  return (
    <ul className="divide-y divide-white/5">
      {alertas.map((a) => (
        <li key={`${a.producto.id}-${a.almacen}`} className="flex items-center justify-between gap-3 py-2.5 text-sm">
          <span className="min-w-0">
            {tienePermiso('catalogo.view_producto')
              ? <Link to={`/panel/productos/${a.producto.id}`} className="block truncate hover:text-rojo-300">{a.producto.nombre}</Link>
              : <span className="block truncate">{a.producto.nombre}</span>}
            <span className="text-xs text-texto-tenue">{a.producto.codigo} · {a.almacen}</span>
          </span>
          <span className="shrink-0 text-right tabular-nums">
            <span className={`font-display text-lg font-black ${a.stockActual === 0 ? 'text-rojo-300' : 'text-amber-300'}`}>{a.stockActual}</span>
            <span className="block text-[11px] text-texto-tenue">mínimo {a.stockMinimo}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

export default function DashboardInventario() {
  const { periodo, cambiarPeriodo, datos, actualizando } = useDashboard(DASHBOARD_INVENTARIO)
  const d = datos?.dashboardInventario
  const movimientos = d && [
    { nombre: 'Entró por compras', cantidad: d.unidadesCompradas },
    { nombre: 'Entró por ingresos manuales', cantidad: d.unidadesIngresadas },
    { nombre: 'Salió por ventas', cantidad: d.unidadesVendidas },
    { nombre: 'Salió por egresos manuales', cantidad: d.unidadesEgresadas },
  ]

  return (
    <>
      <EncabezadoPanel titulo="Dashboard de inventario" texto="Cuánto stock hay, cuánto vale y qué conviene reponer.">
        <FiltroPeriodo valor={periodo.clave} alCambiar={cambiarPeriodo} id="periodo-inventario" />
      </EncabezadoPanel>

      {!d ? <EsqueletoDashboard /> : (
        <div className={`space-y-6 transition-opacity ${actualizando ? 'opacity-50' : ''}`}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <TarjetaMetrica indice={0} titulo="Valor del stock" icono={Coins} valor={d.valorVenta} formato={formatoBs} pie="a precio de venta" />
            <TarjetaMetrica indice={1} titulo="Valor a costo" icono={Wallet} valor={d.valorCosto} formato={formatoBs} pie={d.productosSinCosto ? `${d.productosSinCosto} productos sin precio de compra` : 'a precio de compra'} />
            <TarjetaMetrica indice={2} titulo="Unidades en stock" icono={Boxes} valor={d.unidadesEnStock} pie={`${d.productosActivos} productos activos`} />
            <TarjetaMetrica indice={3} titulo="Stock inmóvil" icono={Snail} valor={d.valorInmovil} formato={formatoBs} pie="sin ventas en el período" />
          </div>

          <Pendientes items={PENDIENTES} datos={d} />

          <div className="grid gap-6 xl:grid-cols-3">
            <Seccion titulo="Stock por categoría (a precio de venta)" className="xl:col-span-2" retraso={0.3}>
              <BarrasHorizontales filas={principales(d.stockPorCategoria)} unidad="unidades" vacio="No hay stock cargado" />
            </Seccion>
            <Seccion titulo="Alertas de stock" retraso={0.35}>
              <Alertas alertas={d.alertas} />
            </Seccion>
          </div>

          <Seccion titulo="Unidades que entraron y salieron en el período" retraso={0.4}>
            <BarrasHorizontales porCantidad unidad="unidades" filas={movimientos} />
          </Seccion>
        </div>
      )}
    </>
  )
}
