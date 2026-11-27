import { gql } from '@apollo/client'
import { useMutation, useQuery } from '@apollo/client/react'
import { motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Ban, PackageCheck, PartyPopper } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { toast } from 'sonner'

import emblema from '@/assets/marca/emblema.webp'
import DatosEntrega from '@/components/pedido/DatosEntrega'
import EstadoDelPago from '@/components/pedido/EstadoDelPago'
import { BotonNota } from '@/components/pedido/NotaCompra'
import HistorialPagos from '@/components/pedido/HistorialPagos'
import CuentaRegresiva from '@/components/producto/CuentaRegresiva'
import Boton from '@/components/ui/Boton'
import Dialogo from '@/components/ui/Dialogo'
import Insignia from '@/components/ui/Insignia'
import NoEncontrado from '@/pages/NoEncontrado'
import { mensajeError } from '@/utilidades/errores'
import { ESTADO_PREVENTA, fechaHora, METODO_PAGO, TIPO_ENTREGA } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

const MI_PREVENTA = gql`
  query MiPreventa($id: ID!) {
    miPreventa(id: $id) {
      id codigo fechaReserva fechaEstimada estado metodoPago montoSubtotal costoEnvio montoTotal fechaLimitePago motivoAnulacion
      tipoEntrega direccionEnvio ciudadEnvio nombreReceptor telefonoReceptor referencia horarioPreferido ciReceptor terminal { id nombre ciudad direccion } flota { id nombre telefono }
      detalles { id cantidad precioUnitario subtotal producto { id slug nombre imagenUrl } }
      venta { id codigo }
      pagos { id estado metodo monto fechaPago observacion comprobanteUrl }
    }
  }
`
const CANCELAR = gql`mutation CancelarMiPreventa($id: ID!, $motivo: String!) { cancelarMiPreventa(id: $id, motivo: $motivo) { id estado } }`

export default function DetallePreventa() {
  const { id } = useParams()
  const { state } = useLocation()
  const [cancelando, setCancelando] = useState(false)
  const { data, loading, refetch } = useQuery(MI_PREVENTA, { variables: { id }, fetchPolicy: 'cache-and-network' })
  const preventa = data?.miPreventa
  useQuery(MI_PREVENTA, { variables: { id }, pollInterval: 15000, skip: preventa?.estado !== 'PENDIENTE_PAGO', fetchPolicy: 'network-only' })
  const [cancelar, { loading: cancelandoPreventa }] = useMutation(CANCELAR)

  if (loading && !preventa) return <div className="h-96 animate-pulse bg-negro-850" />
  if (!preventa) return <NoEncontrado />

  const detalle = preventa.detalles[0]
  const enRevision = preventa.pagos.some((p) => p.estado === 'PENDIENTE')

  async function confirmarCancelacion() {
    try {
      await cancelar({ variables: { id: preventa.id, motivo: 'Cancelada por el cliente.' } })
      toast.success(`Reserva ${preventa.codigo} cancelada`)
      setCancelando(false)
      refetch()
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  return (
    <div className="space-y-6">
      <Link to="/mi-cuenta/preventas" className="inline-flex items-center gap-2 text-sm text-texto-suave hover:text-white"><ArrowLeft className="size-4" /> Mis preventas</Link>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl uppercase sm:text-4xl">Reserva {preventa.codigo}</h1>
          <p className="mt-1 text-sm text-texto-tenue">{fechaHora(preventa.fechaReserva)} · {METODO_PAGO[preventa.metodoPago]} · {TIPO_ENTREGA[preventa.tipoEntrega]}</p>
        </div>
        <Insignia estado={ESTADO_PREVENTA[preventa.estado]} pulso={preventa.estado === 'PENDIENTE_PAGO'} className="text-xs" />
      </div>

      {state?.nuevo && (
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="flex items-center gap-4 border border-emerald-400/30 bg-emerald-400/5 p-5">
          <motion.span animate={{ rotate: [0, -15, 15, -10, 0], scale: [1, 1.2, 1] }} transition={{ duration: 1.2 }}><PartyPopper className="size-9 text-emerald-300" /></motion.span>
          <div>
            <p className="font-display font-bold uppercase text-emerald-200">¡Reserva registrada!</p>
            <p className="text-sm text-texto-suave">
              {preventa.estado === 'PENDIENTE_PAGO' && preventa.metodoPago === 'QR' ? 'Último paso: paga con el QR de abajo para asegurar tu unidad y el precio.' : 'Te avisaremos apenas llegue el producto.'}
            </p>
          </div>
        </motion.div>
      )}

      {preventa.estado === 'PENDIENTE_PAGO' && (
        <EstadoDelPago documento={preventa} preventaId={preventa.id} alEnviar={() => refetch()} textoEfectivo="en la tienda para confirmar tu reserva" />
      )}

      {preventa.venta && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-wrap items-center justify-between gap-4 border border-sky-400/30 bg-sky-400/5 p-5">
          <span className="flex items-center gap-3"><PackageCheck className="size-8 text-sky-300" /> <span><b className="font-display uppercase">¡Tu producto llegó!</b><br /><span className="text-sm text-texto-suave">Generamos el pedido {preventa.venta.codigo} para entregártelo.</span></span></span>
          <Boton to={`/mi-cuenta/pedidos/${preventa.venta.id}`} variante="contorno">Ver pedido <ArrowRight className="size-4" /></Boton>
        </motion.div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <section className="border border-white/5 bg-negro-850 p-5 sm:p-6">
          <div className="flex items-center gap-4">
            <img src={detalle.producto.imagenUrl || emblema} alt="" className={`size-20 bg-negro-800 ${detalle.producto.imagenUrl ? 'object-cover' : 'object-contain p-3 opacity-40'}`} />
            <div className="flex-1">
              <Link to={`/producto/${detalle.producto.slug}`} className="font-display font-bold hover:text-rojo-300">{detalle.producto.nombre}</Link>
              <p className="text-sm text-texto-tenue">{detalle.cantidad} × {formatoBs(detalle.precioUnitario)} · precio asegurado</p>
            </div>
          </div>
          <dl className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm">
            <div className="flex justify-between"><dt className="text-texto-suave">Subtotal</dt><dd>{formatoBs(preventa.montoSubtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-texto-suave">Envío</dt><dd>{Number(preventa.costoEnvio) ? formatoBs(preventa.costoEnvio) : 'Gratis'}</dd></div>
            <div className="flex justify-between pt-2 font-display text-xl font-black"><dt>Total</dt><dd>{formatoBs(preventa.montoTotal)}</dd></div>
          </dl>
          <h2 className="mt-8 mb-3 font-display text-sm font-bold uppercase tracking-widest text-texto-suave">Pagos</h2>
          <HistorialPagos pagos={preventa.pagos} />
        </section>

        <div className="space-y-6">
          {preventa.fechaEstimada && ['PENDIENTE_PAGO', 'CONFIRMADA'].includes(preventa.estado) && (
            <section className="border border-rojo-500/30 bg-rojo-900/20 p-5">
              <p className="mb-3 text-sm text-texto-suave">Llegada estimada</p>
              <CuentaRegresiva fecha={preventa.fechaEstimada} compacto />
            </section>
          )}
          <section className="border border-white/5 bg-negro-850 p-5">
            <h2 className="mb-4 font-display text-sm font-bold uppercase tracking-widest text-texto-suave">Entrega</h2>
            <DatosEntrega datos={preventa} />
          </section>
          {['CONFIRMADA', 'CONVERTIDA'].includes(preventa.estado) && <BotonNota preventaId={preventa.id} className="w-full" />}
          {preventa.estado === 'PENDIENTE_PAGO' && !enRevision && (
            <Boton variante="fantasma" className="w-full" onClick={() => setCancelando(true)}><Ban className="size-4" /> Cancelar reserva</Boton>
          )}
          {preventa.motivoAnulacion && <p className="text-sm text-texto-tenue">Motivo: {preventa.motivoAnulacion}</p>}
        </div>
      </div>

      <Dialogo
        abierto={cancelando}
        alCerrar={() => setCancelando(false)}
        titulo={`¿Cancelar ${preventa.codigo}?`}
        acciones={(
          <>
            <Boton variante="fantasma" onClick={() => setCancelando(false)}>Volver</Boton>
            <Boton cargando={cancelandoPreventa} onClick={confirmarCancelacion}>Sí, cancelar</Boton>
          </>
        )}
      >
        Perderás la unidad reservada para este lanzamiento.
      </Dialogo>
    </div>
  )
}
