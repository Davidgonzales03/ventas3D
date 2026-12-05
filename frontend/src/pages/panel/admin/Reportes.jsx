import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'
import { motion } from 'motion/react'
import { Download, Printer } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'

import BarrasHorizontales from '@/components/panel/BarrasHorizontales'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import { RangoFechas, Selector } from '@/components/panel/Filtros'
import FiltroPeriodo from '@/components/panel/FiltroPeriodo'
import Seccion from '@/components/panel/Seccion'
import TarjetaMetrica from '@/components/panel/TarjetaMetrica'
import Boton from '@/components/ui/Boton'
import { calcularPeriodo } from '@/panel/periodos'
import { descargarCSV } from '@/utilidades/csv'
import { fechaCorta, METODO_PAGO, TIPO_ENTREGA } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

const GraficoVentas = lazy(() => import('@/components/panel/GraficoVentas'))

const REPORTES = gql`
  query Reportes($desde: Date, $hasta: Date, $agrupacion: Agrupacion!) {
    resumenDashboard(desde: $desde, hasta: $hasta) { totalVentas ventasBrutas reembolsado cantidadReembolsos cantidadVentas ticketPromedio variacionTotal variacionCantidad }
    ventasPorPeriodo(desde: $desde, hasta: $hasta, agrupacion: $agrupacion) { periodo total cantidad }
    productosMasVendidos(desde: $desde, hasta: $hasta, limite: 10) { cantidad total utilidad producto { id codigo nombre } }
    ventasPorCategoria(desde: $desde, hasta: $hasta) { nombre cantidad total }
    ingresosPorMetodoPago(desde: $desde, hasta: $hasta) { metodo cantidad total }
    ventasPorTipoEntrega(desde: $desde, hasta: $hasta) { tipoEntrega cantidad total }
    comprasPorProveedor(desde: $desde, hasta: $hasta) { nombre cantidad total }
  }
`
const AGRUPACIONES = { DIA: 'Por día', SEMANA: 'Por semana', MES: 'Por mes' }
const TOTAL_CSV = { titulo: 'Total (Bs)', csv: (f) => Number(f.total) }

function BotonCSV({ archivo, columnas, filas }) {
  return (
    <button onClick={() => descargarCSV(archivo, columnas, filas)} disabled={!filas.length} className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-texto-suave transition-colors hover:text-white disabled:opacity-30 print:hidden">
      <Download className="size-3.5" /> CSV
    </button>
  )
}

function TablaReporte({ columnas, filas }) {
  if (!filas.length) return <p className="py-6 text-center text-sm text-texto-tenue">Sin datos en este período.</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-white/10 text-left text-[11px] uppercase tracking-widest text-texto-tenue">
            {columnas.map((c) => <th key={c.titulo} className={`py-2 pr-4 font-semibold ${c.derecha ? 'text-right' : ''}`}>{c.titulo}</th>)}
          </tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <motion.tr key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 15) * 0.02 }} className="border-b border-white/5 last:border-0">
              {columnas.map((c) => <td key={c.titulo} className={`py-2 pr-4 ${c.derecha ? 'text-right tabular-nums' : ''}`}>{c.celda(f)}</td>)}
            </motion.tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function Reportes() {
  const [periodo, setPeriodo] = useState(() => calcularPeriodo('30'))
  const { data, previousData, loading } = useQuery(REPORTES, {
    variables: { desde: periodo.desde, hasta: periodo.hasta, agrupacion: periodo.agrupacion },
    fetchPolicy: 'cache-and-network',
  })
  const datos = data ?? previousData
  const sufijo = `${periodo.desde}_a_${periodo.hasta}`
  const rango = `${fechaCorta(`${periodo.desde}T00:00:00`)} al ${fechaCorta(`${periodo.hasta}T00:00:00`)}`

  const columnasPeriodo = [
    { titulo: 'Período', celda: (f) => fechaCorta(`${f.periodo}T00:00:00`), csv: (f) => f.periodo },
    { titulo: 'Pedidos', derecha: true, celda: (f) => f.cantidad, csv: (f) => f.cantidad },
    { titulo: 'Total', derecha: true, celda: (f) => formatoBs(f.total), ...TOTAL_CSV },
  ]
  const columnasProductos = [
    { titulo: '#', celda: (f) => <b className="text-rojo-400">{datos.productosMasVendidos.indexOf(f) + 1}</b>, csv: (f) => datos.productosMasVendidos.indexOf(f) + 1 },
    { titulo: 'Producto', celda: (f) => <span><b>{f.producto.nombre}</b> <span className="text-xs text-texto-tenue">{f.producto.codigo}</span></span>, csv: (f) => f.producto.nombre },
    { titulo: 'Unidades', derecha: true, celda: (f) => f.cantidad, csv: (f) => f.cantidad },
    { titulo: 'Total', derecha: true, celda: (f) => formatoBs(f.total), ...TOTAL_CSV },
    {
      titulo: 'Utilidad', derecha: true,
      celda: (f) => (f.utilidad === null ? <span className="text-texto-tenue" title="Sin precio de compra cargado">—</span> : formatoBs(f.utilidad)),
      csv: (f) => (f.utilidad === null ? '' : Number(f.utilidad)),
    },
  ]
  const columnasNombre = (etiqueta, unidad) => [
    { titulo: etiqueta, csv: (f) => f.nombre },
    { titulo: unidad, csv: (f) => f.cantidad },
    TOTAL_CSV,
  ]

  return (
    <div className="imprimible">
      <EncabezadoPanel titulo="Reportes" texto={`Ventas y compras del ${rango}.`}>
        <Boton variante="contorno" onClick={() => window.print()} className="print:hidden"><Printer className="size-4" /> Imprimir</Boton>
      </EncabezadoPanel>
      <div className="mb-6 flex flex-wrap items-center gap-2 print:hidden">
        <FiltroPeriodo id="reportes" valor={periodo.clave} alCambiar={(clave) => setPeriodo(calcularPeriodo(clave))} />
        <RangoFechas desde={periodo.desde} hasta={periodo.hasta} alCambiar={(cambio) => Object.values(cambio)[0] && setPeriodo((p) => ({ ...p, ...cambio, clave: 'personalizado' }))} />
        <Selector etiqueta="Agrupar" valor={periodo.agrupacion} alCambiar={(agrupacion) => setPeriodo((p) => ({ ...p, agrupacion }))} opciones={AGRUPACIONES} todos={null} />
      </div>

      {!datos ? (
        <div className="h-96 animate-pulse bg-negro-850" />
      ) : (
        <div className={`space-y-6 transition-opacity ${loading && !data ? 'opacity-50' : ''}`}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
            <TarjetaMetrica
              indice={0}
              titulo="Total vendido (neto)"
              valor={datos.resumenDashboard.totalVentas}
              formato={formatoBs}
              variacion={datos.resumenDashboard.variacionTotal}
              pie={Number(datos.resumenDashboard.reembolsado)
                ? `${formatoBs(datos.resumenDashboard.ventasBrutas)} − ${formatoBs(datos.resumenDashboard.reembolsado)} en ${datos.resumenDashboard.cantidadReembolsos} ${datos.resumenDashboard.cantidadReembolsos === 1 ? 'devolución' : 'devoluciones'}`
                : datos.resumenDashboard.variacionTotal === null ? 'sin período anterior' : 'vs. período anterior'}
            />
            <TarjetaMetrica indice={1} titulo="Pedidos" valor={datos.resumenDashboard.cantidadVentas} variacion={datos.resumenDashboard.variacionCantidad} pie={datos.resumenDashboard.variacionCantidad === null ? 'sin período anterior' : 'vs. período anterior'} />
            <TarjetaMetrica indice={2} titulo="Ticket promedio" valor={datos.resumenDashboard.ticketPromedio} formato={formatoBs} pie="por pedido" />
          </div>

          <Seccion titulo={`Ventas ${AGRUPACIONES[periodo.agrupacion].toLowerCase()}`} acciones={<BotonCSV archivo={`ventas_${sufijo}`} columnas={columnasPeriodo} filas={datos.ventasPorPeriodo} />}>
            <div className="print:hidden">
              <Suspense fallback={<div className="h-72 animate-pulse bg-negro-800" />}>
                <GraficoVentas serie={datos.ventasPorPeriodo} agrupacion={periodo.agrupacion} />
              </Suspense>
            </div>
            {/* En pantalla se ve el gráfico; al imprimir, la tabla */}
            <div className="hidden print:block"><TablaReporte columnas={columnasPeriodo} filas={datos.ventasPorPeriodo} /></div>
          </Seccion>

          <Seccion titulo="Productos más vendidos" retraso={0.05} acciones={<BotonCSV archivo={`mas_vendidos_${sufijo}`} columnas={columnasProductos} filas={datos.productosMasVendidos} />}>
            <TablaReporte columnas={columnasProductos} filas={datos.productosMasVendidos} />
          </Seccion>

          <div className="grid gap-6 lg:grid-cols-2">
            <Seccion titulo="Ventas por categoría" retraso={0.1} acciones={<BotonCSV archivo={`categorias_${sufijo}`} columnas={columnasNombre('Categoría', 'Unidades')} filas={datos.ventasPorCategoria} />}>
              <BarrasHorizontales filas={datos.ventasPorCategoria} unidad="unidades" />
            </Seccion>
            <Seccion titulo="Compras por proveedor" retraso={0.15} acciones={<BotonCSV archivo={`compras_${sufijo}`} columnas={columnasNombre('Proveedor', 'Compras')} filas={datos.comprasPorProveedor} />}>
              <BarrasHorizontales filas={datos.comprasPorProveedor} unidad="compras" />
            </Seccion>
            <Seccion
              titulo="Cobrado por método de pago"
              retraso={0.2}
              acciones={<BotonCSV archivo={`metodos_${sufijo}`} columnas={[{ titulo: 'Método', csv: (f) => METODO_PAGO[f.metodo] }, { titulo: 'Pagos', csv: (f) => f.cantidad }, TOTAL_CSV]} filas={datos.ingresosPorMetodoPago} />}
            >
              <BarrasHorizontales filas={datos.ingresosPorMetodoPago.map((m) => ({ ...m, nombre: METODO_PAGO[m.metodo] }))} unidad="pagos" />
            </Seccion>
            <Seccion
              titulo="Ventas por tipo de entrega"
              retraso={0.25}
              acciones={<BotonCSV archivo={`entregas_${sufijo}`} columnas={[{ titulo: 'Tipo', csv: (f) => TIPO_ENTREGA[f.tipoEntrega] }, { titulo: 'Pedidos', csv: (f) => f.cantidad }, TOTAL_CSV]} filas={datos.ventasPorTipoEntrega} />}
            >
              <BarrasHorizontales filas={datos.ventasPorTipoEntrega.map((t) => ({ ...t, nombre: TIPO_ENTREGA[t.tipoEntrega] }))} unidad="pedidos" />
            </Seccion>
          </div>
        </div>
      )}
    </div>
  )
}
