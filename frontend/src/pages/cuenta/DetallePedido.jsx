import { gql } from '@apollo/client'
import { useMutation, useQuery } from '@apollo/client/react'
import { motion } from 'motion/react'
import { ArrowLeft, Ban, PartyPopper } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { toast } from 'sonner'

import emblema from '@/assets/marca/emblema.webp'
import DatosEntrega from '@/components/pedido/DatosEntrega'
import EstadoDelPago from '@/components/pedido/EstadoDelPago'
import { BotonNota } from '@/components/pedido/NotaCompra'
import HistorialPagos from '@/components/pedido/HistorialPagos'
import ReporteDanio from '@/components/pedido/ReporteDanio'
import Seguimiento from '@/components/pedido/Seguimiento'
import Boton from '@/components/ui/Boton'
import Dialogo from '@/components/ui/Dialogo'
import Insignia from '@/components/ui/Insignia'
import NoEncontrado from '@/pages/NoEncontrado'
import { mensajeError } from '@/utilidades/errores'
import { ESTADO_VENTA, fechaHora, METODO_PAGO } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

const MI_PEDIDO = gql`
  query MiPedido($id: ID!) {
    miPedido(id: $id) {
      id codigo fechaVenta estado estadoPago metodoPago montoSubtotal costoEnvio montoTotal fechaLimitePago motivoAnulacion codigoPreventa
      detalles { id cantidad precioUnitario subtotal producto { id slug nombre imagenUrl } }
      entrega {
        id tipoEntrega estado nombreReceptor telefonoReceptor departamentoEnvio ciudadEnvio direccionEnvio
        empresaTransportadora numeroGuia fechaEstimada repartidor { id nombreCompleto }
        referencia horarioPreferido ciReceptor terminal { id nombre ciudad direccion } flota { id nombre telefono }
        seguimiento { clave titulo completado fecha }
      }
      pagos { id estado metodo monto fechaPago observacion comprobanteUrl }
      puedeReportarDanio plazoReporteDanio
      devolucion {
        id estado porcentajeReembolso montoReembolso metodoReembolso respuesta fechaResolucion creadoEn
        fechaLimite guiaEnvio fechaEnvioCliente comprobanteUrl
        detalles { id cantidad subtotal producto { id nombre } }
      }
    }
  }
`

const CANCELAR = gql`mutation CancelarMiPedido($id: ID!, $motivo: String!) { cancelarMiPedido(id: $id, motivo: $motivo) { id estado } }`

function Tarjeta({ titulo, children, className = '' }) {
  return (
    <motion.section initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className={`border border-white/5 bg-negro-850 p-5 sm:p-6 ${className}`}>
      <h2 className="mb-4 font-display text-sm font-bold uppercase tracking-widest text-texto-suave">{titulo}</h2>
      {children}
    </motion.section>
  )
}

export default function DetallePedido() {
  const { id } = useParams()
  const { state } = useLocation()
  const [cancelando, setCancelando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const { data, loading, refetch } = useQuery(MI_PEDIDO, { variables: { id }, fetchPolicy: 'cache-and-network' })
  const pedido = data?.miPedido
  // Mientras haya algo en curso, la página consulta el estado cada 15 s
  const enCurso = pedido && !['ENTREGADA', 'CANCELADA'].includes(pedido.estado)
  useQuery(MI_PEDIDO, { variables: { id }, pollInterval: 15000, skip: !enCurso, fetchPolicy: 'network-only' })
  const [cancelar, { loading: cancelandoPedido }] = useMutation(CANCELAR)

  if (loading && !pedido) return <div className="h-96 animate-pulse bg-negro-850" />
  if (!pedido) return <NoEncontrado />

  const entrega = pedido.entrega
  const pendienteDePago = pedido.estadoPago === 'PENDIENTE' && pedido.estado !== 'CANCELADA'
  const enRevision = pedido.pagos.some((p) => p.estado === 'PENDIENTE')
  const cancelable = ['PENDIENTE', 'CONFIRMADA'].includes(pedido.estado) && pedido.estadoPago === 'PENDIENTE' && !enRevision

  async function confirmarCancelacion() {
    try {
      await cancelar({ variables: { id: pedido.id, motivo: motivo.trim() || 'Cancelado por el cliente.' } })
      toast.success(`Pedido ${pedido.codigo} cancelado`)
      setCancelando(false)
      refetch()
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  return (
    <div className="space-y-6">
      <Link to="/mi-cuenta/pedidos" className="inline-flex items-center gap-2 text-sm text-texto-suave hover:text-white"><ArrowLeft className="size-4" /> Mis pedidos</Link>

      {state?.nuevo && (
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="flex items-center gap-4 border border-emerald-400/30 bg-emerald-400/5 p-5">
          <motion.span animate={{ rotate: [0, -15, 15, -10, 0], scale: [1, 1.2, 1] }} transition={{ duration: 1.2 }}><PartyPopper className="size-9 text-emerald-300" /></motion.span>
          <div>
            <p className="font-display font-bold uppercase text-emerald-200">¡Gracias por tu compra!</p>
            <p className="text-sm text-texto-suave">
              Guardamos tu pedido.{' '}
              {pendienteDePago && pedido.metodoPago === 'QR' ? 'Último paso: paga con el QR de abajo y lo empezamos a preparar.' : 'Te avisaremos por correo cada vez que avance.'}
            </p>
          </div>
        </motion.div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl uppercase sm:text-4xl">Pedido {pedido.codigo}</h1>
          <p className="mt-1 text-sm text-texto-tenue">{fechaHora(pedido.fechaVenta)} · {METODO_PAGO[pedido.metodoPago]}{pedido.codigoPreventa && ` · de la preventa ${pedido.codigoPreventa}`}</p>
        </div>
        <Insignia estado={ESTADO_VENTA[pedido.estado]} pulso={pedido.estado === 'PENDIENTE'} className="text-xs" />
      </div>

      {pedido.estado === 'CANCELADA' && pedido.motivoAnulacion && (
        <p className="border-l-4 border-white/20 bg-negro-850 p-4 text-sm text-texto-suave">Motivo de la cancelación: {pedido.motivoAnulacion}</p>
      )}

      {pendienteDePago && (
        <EstadoDelPago
          documento={pedido}
          ventaId={pedido.id}
          alEnviar={() => refetch()}
          textoEfectivo={entrega?.tipoEntrega === 'RETIRO_TIENDA' ? 'al retirar tu pedido en la tienda' : 'al recibir tu pedido'}
        />
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Tarjeta titulo="Productos">
            <ul className="divide-y divide-white/5">
              {pedido.detalles.map((d) => (
                <li key={d.id} className="flex items-center gap-4 py-3">
                  <Link to={`/producto/${d.producto.slug}`} className="size-16 shrink-0 overflow-hidden bg-negro-800">
                    <img src={d.producto.imagenUrl || emblema} alt="" className={`size-full ${d.producto.imagenUrl ? 'object-cover' : 'object-contain p-3 opacity-30'}`} />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link to={`/producto/${d.producto.slug}`} className="line-clamp-2 text-sm font-bold hover:text-rojo-300">{d.producto.nombre}</Link>
                    <p className="text-xs text-texto-tenue">{d.cantidad} × {formatoBs(d.precioUnitario)}</p>
                  </div>
                  <span className="font-bold">{formatoBs(d.subtotal)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-2 border-t border-white/10 pt-4 text-sm">
              <div className="flex justify-between"><dt className="text-texto-suave">Subtotal</dt><dd>{formatoBs(pedido.montoSubtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-texto-suave">Envío</dt><dd>{Number(pedido.costoEnvio) ? formatoBs(pedido.costoEnvio) : 'Gratis'}</dd></div>
              <div className="flex justify-between pt-2 font-display text-xl font-black"><dt>Total</dt><dd>{formatoBs(pedido.montoTotal)}</dd></div>
            </dl>
          </Tarjeta>

          <Tarjeta titulo="Pagos"><HistorialPagos pagos={pedido.pagos} /></Tarjeta>
        </div>

        <div className="space-y-6">
          {entrega && (
            <Tarjeta titulo="Seguimiento"><Seguimiento pasos={entrega.seguimiento} /></Tarjeta>
          )}
          {entrega && (
            <Tarjeta titulo="Entrega">
              <DatosEntrega datos={entrega} fechaEstimada={entrega.fechaEstimada}>
                {entrega.repartidor && <li className="text-texto-suave">Repartidor: {entrega.repartidor.nombreCompleto}</li>}
                {entrega.numeroGuia && <li className="border-t border-white/10 pt-3 font-bold">Guía de encomienda: {entrega.numeroGuia}</li>}
              </DatosEntrega>
            </Tarjeta>
          )}
          {(pedido.devolucion || pedido.puedeReportarDanio) && (
            <Tarjeta titulo={pedido.devolucion ? 'Devolución' : '¿Llegó dañado?'}><ReporteDanio pedido={pedido} alEnviar={() => refetch()} /></Tarjeta>
          )}
          {pedido.estadoPago === 'PAGADO' && <BotonNota ventaId={pedido.id} className="w-full" />}
          {cancelable && (
            <Boton variante="fantasma" className="w-full" onClick={() => setCancelando(true)}><Ban className="size-4" /> Cancelar pedido</Boton>
          )}
        </div>
      </div>

      <Dialogo
        abierto={cancelando}
        alCerrar={() => setCancelando(false)}
        titulo={`¿Cancelar ${pedido.codigo}?`}
        acciones={(
          <>
            <Boton variante="fantasma" onClick={() => setCancelando(false)}>Volver</Boton>
            <Boton cargando={cancelandoPedido} onClick={confirmarCancelacion}>Sí, cancelar</Boton>
          </>
        )}
      >
        <p>Los productos vuelven a estar disponibles para otros clientes.</p>
        <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo (opcional)" rows={3} className="mt-4 w-full border border-white/10 bg-negro-950 p-3 text-sm text-white outline-none focus:border-rojo-500" />
      </Dialogo>
    </div>
  )
}
