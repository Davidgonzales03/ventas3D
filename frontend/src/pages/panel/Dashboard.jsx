import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'
import { motion } from 'motion/react'
import { AlertTriangle, ArrowUpRight, CalendarClock, ClipboardCheck, Coins, PackageSearch, Receipt, ShoppingCart, Truck, Wallet } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router'

import { useAuth } from '@/auth/contexto'
import BarrasHorizontales from '@/components/panel/BarrasHorizontales'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import FiltroPeriodo from '@/components/panel/FiltroPeriodo'
import NumeroAnimado from '@/components/panel/NumeroAnimado'
import TarjetaMetrica from '@/components/panel/TarjetaMetrica'
import { menuPermitido } from '@/panel/menu'
import { calcularPeriodo } from '@/panel/periodos'
import { METODO_PAGO, TIPO_ENTREGA } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

const GraficoVentas = lazy(() => import('@/components/panel/GraficoVentas'))

const DASHBOARD = gql`
  query Dashboard($desde: Date, $hasta: Date, $agrupacion: Agrupacion!) {
    resumenDashboard(desde: $desde, hasta: $hasta) {
      totalVentas cantidadVentas ticketPromedio variacionTotal variacionCantidad
      pedidosPorPagar pedidosPorPreparar comprobantesEnRevision entregasSinRepartidor preventasPorConvertir productosStockBajo
    }
    ventasPorPeriodo(desde: $desde, hasta: $hasta, agrupacion: $agrupacion) { periodo total cantidad }
    productosMasVendidos(desde: $desde, hasta: $hasta, limite: 5) { cantidad total producto { id nombre } }
    ventasPorCategoria(desde: $desde, hasta: $hasta) { nombre cantidad total }
    ingresosPorMetodoPago(desde: $desde, hasta: $hasta) { metodo cantidad total }
    ventasPorTipoEntrega(desde: $desde, hasta: $hasta) { tipoEntrega cantidad total }
  }
`

const PENDIENTES = [
  { clave: 'comprobantesEnRevision', texto: 'Comprobantes por revisar', a: '/panel/pagos', icono: Receipt, permiso: 'pagos.view_pago' },
  { clave: 'pedidosPorPreparar', texto: 'Pedidos por preparar', a: '/panel/pedidos?estado=CONFIRMADA', icono: ClipboardCheck, permiso: 'ventas.view_notaventa' },
  { clave: 'pedidosPorPagar', texto: 'Pedidos por cobrar', a: '/panel/pedidos?estadoPago=PENDIENTE', icono: Wallet, permiso: 'ventas.view_notaventa' },
  { clave: 'entregasSinRepartidor', texto: 'Entregas sin repartidor', a: '/panel/entregas?sinRepartidor=1', icono: Truck, permiso: 'entregas.view_entrega' },
  { clave: 'preventasPorConvertir', texto: 'Preventas por convertir', a: '/panel/preventas?estado=CONFIRMADA', icono: CalendarClock, permiso: 'ventas.view_preventa' },
  { clave: 'productosStockBajo', texto: 'Productos con stock bajo', a: '/panel/stock?alerta=1', icono: AlertTriangle, permiso: 'inventario.view_controlproducto' },
]

function Tarjeta({ titulo, children, className = '', retraso = 0 }) {
  return (
    <motion.section initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: retraso, duration: 0.5 }} className={`border border-white/5 bg-negro-850 p-5 ${className}`}>
      <h2 className="mb-5 font-display text-xs font-bold uppercase tracking-[0.2em] text-texto-suave">{titulo}</h2>
      {children}
    </motion.section>
  )
}

function Pendiente({ item, valor, indice }) {
  const { tienePermiso } = useAuth()
  const Icono = item.icono
  const urgente = valor > 0
  const contenido = (
    <>
      <span className={`grid size-10 shrink-0 place-items-center ${urgente ? 'bg-rojo-500 text-white shadow-brillo' : 'bg-white/5 text-texto-tenue'}`}>
        <Icono className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block font-display text-2xl font-black leading-none ${urgente ? '' : 'text-texto-tenue'}`}><NumeroAnimado valor={valor} /></span>
        <span className="mt-1 block truncate text-xs text-texto-suave">{item.texto}</span>
      </span>
      {tienePermiso(item.permiso) && <ArrowUpRight className="size-4 shrink-0 text-texto-tenue transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-rojo-400" />}
    </>
  )
  const clases = `group flex items-center gap-3 border p-3 transition-colors ${urgente ? 'border-rojo-500/30 bg-rojo-500/5 hover:border-rojo-500/70' : 'border-white/5 bg-negro-850 hover:border-white/15'}`
  return (
    <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.2 + indice * 0.05 }}>
      {tienePermiso(item.permiso) ? <Link to={item.a} className={clases}>{contenido}</Link> : <div className={clases}>{contenido}</div>}
    </motion.div>
  )
}

/** Inicio del panel para roles sin reportes (p. ej. repartidor o almacenero): accesos a sus secciones. */
function Bienvenida() {
  const { usuario, tienePermiso } = useAuth()
  const secciones = menuPermitido(tienePermiso).flatMap((g) => g.items)
  return (
    <>
      <EncabezadoPanel titulo={`Hola, ${usuario.nombreCompleto.split(' ')[0]}`} texto="Estas son las secciones de tu rol." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {secciones.map(({ a, texto, icono: Icono }, i) => (
          <motion.div key={a} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <Link to={a} className="group corte-diagonal flex items-center gap-4 border border-white/5 bg-negro-850 p-5 transition-all hover:-translate-y-1 hover:border-rojo-500/50">
              <span className="grid size-12 place-items-center bg-rojo-500/10 text-rojo-400 transition-all group-hover:bg-rojo-500 group-hover:text-white group-hover:shadow-brillo"><Icono className="size-6" /></span>
              <span className="font-display font-bold uppercase">{texto}</span>
              <ArrowUpRight className="ml-auto size-5 text-texto-tenue transition-transform group-hover:translate-x-1 group-hover:-translate-y-1 group-hover:text-rojo-400" />
            </Link>
          </motion.div>
        ))}
      </div>
    </>
  )
}

function Indicadores() {
  const [periodo, setPeriodo] = useState(() => calcularPeriodo('30'))
  const { data, previousData, loading } = useQuery(DASHBOARD, {
    variables: { desde: periodo.desde, hasta: periodo.hasta, agrupacion: periodo.agrupacion },
    fetchPolicy: 'cache-and-network',
    pollInterval: 60000,
  })
  // Al cambiar de período se mantiene lo anterior atenuado (sin saltos) hasta que llegan los datos nuevos
  const datos = data ?? previousData
  const resumen = datos?.resumenDashboard

  return (
    <>
      <EncabezadoPanel titulo="Dashboard" texto="Cómo van las ventas y qué necesita atención hoy.">
        <FiltroPeriodo valor={periodo.clave} alCambiar={(clave) => setPeriodo(calcularPeriodo(clave))} />
      </EncabezadoPanel>

      {!resumen ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-36 animate-pulse bg-negro-850" />)}</div>
      ) : (
        <div className={`space-y-6 transition-opacity ${loading && !data ? 'opacity-50' : ''}`}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <TarjetaMetrica indice={0} titulo="Ventas" icono={Coins} valor={resumen.totalVentas} formato={formatoBs} variacion={resumen.variacionTotal} pie={resumen.variacionTotal === null ? 'sin período anterior' : 'vs. período anterior'} />
            <TarjetaMetrica indice={1} titulo="Pedidos" icono={ShoppingCart} valor={resumen.cantidadVentas} variacion={resumen.variacionCantidad} pie={resumen.variacionCantidad === null ? 'sin período anterior' : 'vs. período anterior'} />
            <TarjetaMetrica indice={2} titulo="Ticket promedio" icono={Receipt} valor={resumen.ticketPromedio} formato={formatoBs} pie="por pedido" />
            <TarjetaMetrica indice={3} titulo="Stock bajo" icono={PackageSearch} valor={resumen.productosStockBajo} pie="productos en o bajo el mínimo" />
          </div>

          <div>
            <h2 className="mb-3 font-display text-xs font-bold uppercase tracking-[0.2em] text-texto-suave">Necesita atención</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {PENDIENTES.map((item, i) => <Pendiente key={item.clave} item={item} valor={resumen[item.clave]} indice={i} />)}
            </div>
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            <Tarjeta titulo="Ventas en Bs" className="xl:col-span-2" retraso={0.3}>
              <Suspense fallback={<div className="h-72 animate-pulse bg-negro-800" />}>
                <GraficoVentas serie={datos.ventasPorPeriodo} agrupacion={periodo.agrupacion} />
              </Suspense>
            </Tarjeta>
            <Tarjeta titulo="Más vendidos" retraso={0.35}>
              <BarrasHorizontales porCantidad unidad="unidades" filas={datos.productosMasVendidos.map((p) => ({ nombre: p.producto.nombre, total: p.total, cantidad: p.cantidad }))} />
            </Tarjeta>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Tarjeta titulo="Por categoría" retraso={0.4}>
              <BarrasHorizontales filas={datos.ventasPorCategoria} />
            </Tarjeta>
            <Tarjeta titulo="Cobrado por método" retraso={0.45}>
              <BarrasHorizontales unidad="pagos" filas={datos.ingresosPorMetodoPago.map((m) => ({ ...m, nombre: METODO_PAGO[m.metodo] }))} />
            </Tarjeta>
            <Tarjeta titulo="Por tipo de entrega" retraso={0.5}>
              <BarrasHorizontales filas={datos.ventasPorTipoEntrega.map((t) => ({ ...t, nombre: TIPO_ENTREGA[t.tipoEntrega] }))} />
            </Tarjeta>
          </div>
        </div>
      )}
    </>
  )
}

export default function Dashboard() {
  const { tienePermiso } = useAuth()
  return tienePermiso('reportes.ver_reportes') ? <Indicadores /> : <Bienvenida />
}
