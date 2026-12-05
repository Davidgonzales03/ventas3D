import { gql } from '@apollo/client'
import { useMutation, useQuery } from '@apollo/client/react'
import { motion } from 'motion/react'
import { ArrowLeft, Ban, Banknote, ChefHat, Mail, PackageX, Phone, Receipt } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'

import emblema from '@/assets/marca/emblema.webp'
import { useAuth } from '@/auth/contexto'
import AccionesEntrega from '@/components/panel/AccionesEntrega'
import DialogoMotivo from '@/components/panel/DialogoMotivo'
import InfoEntrega from '@/components/panel/InfoEntrega'
import Seccion from '@/components/panel/Seccion'
import HistorialPagos from '@/components/pedido/HistorialPagos'
import Boton from '@/components/ui/Boton'
import Dialogo from '@/components/ui/Dialogo'
import Insignia from '@/components/ui/Insignia'
import { CAMPOS_ENTREGA, CAMPOS_PAGO } from '@/panel/campos'
import { mensajeError } from '@/utilidades/errores'
import { ESTADO_DEVOLUCION, ESTADO_PAGO_VENTA, ESTADO_VENTA, fechaHora, METODO_PAGO, METODO_REEMBOLSO } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

const VENTA = gql`
  query Venta($id: ID!) {
    venta(id: $id) {
      id codigo fechaVenta estado estadoPago metodoPago montoSubtotal costoEnvio montoTotal fechaLimitePago
      motivoAnulacion fechaAnulacion codigoPreventa
      cliente { id nombre apellido ci celular correo }
      gestionadoPor { id nombreCompleto }
      anuladoPor { id nombreCompleto }
      detalles { id cantidad precioUnitario subtotal producto { id slug nombre imagenUrl } }
      pagos { ${CAMPOS_PAGO} }
      entrega { ${CAMPOS_ENTREGA} }
      devolucion {
        id estado motivo montoReembolso porcentajeReembolso metodoReembolso respuesta fechaResolucion creadoEn
        detalles { id cantidad producto { id nombre } }
      }
    }
  }
`
const CAMBIAR_ESTADO = gql`mutation CambiarEstadoVenta($id: ID!, $estado: EstadoVenta!) { cambiarEstadoVenta(id: $id, estado: $estado) { id estado } }`
const ANULAR = gql`mutation AnularVenta($id: ID!, $motivo: String!) { anularVenta(id: $id, motivo: $motivo) { id estado motivoAnulacion } }`
const PAGO_EFECTIVO = gql`mutation RegistrarPagoEfectivo($ventaId: ID, $observacion: String!) { registrarPagoEfectivo(ventaId: $ventaId, observacion: $observacion) { id estado } }`

function Lineas({ venta }) {
  return (
    <>
      <ul className="divide-y divide-white/5">
        {venta.detalles.map((d, i) => (
          <motion.li key={d.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.04 }} className="flex items-center gap-4 py-3">
            <img src={d.producto.imagenUrl || emblema} alt="" className={`size-14 shrink-0 bg-negro-800 ${d.producto.imagenUrl ? 'object-cover' : 'object-contain p-2 opacity-30'}`} />
            <div className="min-w-0 flex-1">
              <Link to={`/producto/${d.producto.slug}`} target="_blank" className="line-clamp-2 text-sm font-semibold hover:text-rojo-300">{d.producto.nombre}</Link>
              <p className="text-xs text-texto-tenue">{d.cantidad} × {formatoBs(d.precioUnitario)}</p>
            </div>
            <span className="font-semibold tabular-nums">{formatoBs(d.subtotal)}</span>
          </motion.li>
        ))}
      </ul>
      <dl className="mt-3 space-y-1.5 border-t border-white/10 pt-3 text-sm">
        <div className="flex justify-between"><dt className="text-texto-suave">Subtotal</dt><dd className="tabular-nums">{formatoBs(venta.montoSubtotal)}</dd></div>
        <div className="flex justify-between"><dt className="text-texto-suave">Envío</dt><dd className="tabular-nums">{formatoBs(venta.costoEnvio)}</dd></div>
        <div className="flex justify-between pt-1 font-display text-xl font-black"><dt>Total</dt><dd className="tabular-nums">{formatoBs(venta.montoTotal)}</dd></div>
      </dl>
    </>
  )
}

/** Lo siguiente que hay que hacer con el pedido, en un aviso grande arriba de todo. */
function Siguiente({ venta }) {
  const enRevision = venta.pagos.some((p) => p.estado === 'PENDIENTE')
  const mensajes = {
    PENDIENTE: enRevision ? ['Hay un comprobante esperando revisión.', '/panel/pagos'] : ['Esperando el pago QR del cliente.'],
    CONFIRMADA: ['Pásalo a preparación cuando empieces a armarlo.'],
    EN_PREPARACION: venta.entrega?.tipoEntrega === 'RETIRO_TIENDA' ? ['Listo para que el cliente lo retire en tienda.'] : ['Despáchalo cuando salga a reparto o a la transportadora.'],
    ENVIADA: ['En camino: confirma la entrega cuando llegue.'],
  }
  const mensaje = mensajes[venta.estado]
  if (!mensaje) return null
  return (
    <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-wrap items-center gap-3 border-l-4 border-rojo-500 bg-rojo-500/10 px-4 py-3 text-sm">
      <span className="relative flex size-2.5"><span className="absolute inline-flex size-full animate-ping rounded-full bg-rojo-400 opacity-75" /><span className="relative inline-flex size-2.5 rounded-full bg-rojo-500" /></span>
      <span className="flex-1">{mensaje[0]}</span>
      {mensaje[1] && <Link to={mensaje[1]} className="font-semibold text-rojo-300 hover:underline">Revisar ahora →</Link>}
    </motion.div>
  )
}

export default function Pedido() {
  const { id } = useParams()
  const { tienePermiso } = useAuth()
  const [anulando, setAnulando] = useState(false)
  const [cobrando, setCobrando] = useState(false)
  const { data, loading, refetch } = useQuery(VENTA, { variables: { id }, fetchPolicy: 'cache-and-network' })
  const [cambiarEstado, { loading: cambiando }] = useMutation(CAMBIAR_ESTADO)
  const [anular, { loading: anulandoVenta }] = useMutation(ANULAR)
  const [registrarEfectivo, { loading: registrando }] = useMutation(PAGO_EFECTIVO)
  const venta = data?.venta

  if (loading && !venta) return <div className="h-96 animate-pulse bg-negro-850" />
  if (!venta) return <p className="text-texto-suave">El pedido no existe.</p>

  const enRevision = venta.pagos.some((p) => p.estado === 'PENDIENTE')
  const cerrada = ['ENTREGADA', 'CANCELADA'].includes(venta.estado)
  const puedePreparar = venta.estado === 'CONFIRMADA' && tienePermiso('ventas.change_notaventa')
  const puedeCobrar = venta.estadoPago === 'PENDIENTE' && !cerrada && !enRevision && tienePermiso('pagos.add_pago')
  const puedeAnular = !cerrada && tienePermiso('ventas.anular_venta')

  async function ejecutar(promesa, exito) {
    try {
      await promesa
      toast.success(exito)
      refetch()
      return true
    } catch (error) {
      toast.error(mensajeError(error))
      return false
    }
  }

  return (
    <div className="space-y-6">
      <Link to="/panel/pedidos" className="inline-flex items-center gap-2 text-sm text-texto-suave hover:text-white"><ArrowLeft className="size-4" /> Pedidos</Link>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <motion.h1 initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} className="text-3xl uppercase">Pedido {venta.codigo}</motion.h1>
          <p className="mt-1 text-sm text-texto-tenue">
            {fechaHora(venta.fechaVenta)} · {METODO_PAGO[venta.metodoPago]}
            {venta.codigoPreventa && ` · de la preventa ${venta.codigoPreventa}`}
            {venta.gestionadoPor && ` · atendido por ${venta.gestionadoPor.nombreCompleto}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Insignia estado={ESTADO_PAGO_VENTA[venta.estadoPago]} className="text-xs" />
          <Insignia estado={ESTADO_VENTA[venta.estado]} pulso={!cerrada} className="text-xs" />
        </div>
      </div>

      <Siguiente venta={venta} />

      {venta.estado === 'CANCELADA' && (
        <p className="border-l-4 border-white/20 bg-negro-850 p-4 text-sm text-texto-suave">
          Anulado {venta.fechaAnulacion && fechaHora(venta.fechaAnulacion)}{venta.anuladoPor && ` por ${venta.anuladoPor.nombreCompleto}`}: {venta.motivoAnulacion}
        </p>
      )}

      {(puedePreparar || puedeCobrar || puedeAnular) && (
        <div className="flex flex-wrap gap-2">
          {puedePreparar && <Boton cargando={cambiando} onClick={() => ejecutar(cambiarEstado({ variables: { id: venta.id, estado: 'EN_PREPARACION' } }), 'Pedido en preparación')}><ChefHat className="size-4" /> Pasar a preparación</Boton>}
          {puedeCobrar && <Boton variante="contorno" onClick={() => setCobrando(true)}><Banknote className="size-4" /> Registrar pago en efectivo</Boton>}
          {puedeAnular && <Boton variante="fantasma" onClick={() => setAnulando(true)}><Ban className="size-4" /> Anular pedido</Boton>}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_400px]">
        <div className="space-y-6">
          <Seccion titulo="Productos"><Lineas venta={venta} /></Seccion>
          <Seccion titulo="Pagos" retraso={0.1} acciones={enRevision && <Link to="/panel/pagos" className="flex items-center gap-1 text-xs font-semibold text-rojo-300 hover:underline"><Receipt className="size-3.5" /> Revisar comprobante</Link>}>
            <HistorialPagos pagos={venta.pagos} />
          </Seccion>
          {venta.devolucion && (
            <Seccion
              titulo="Devolución por producto dañado"
              retraso={0.15}
              acciones={<Link to={`/panel/devoluciones?estado=${venta.devolucion.estado}`} className="flex items-center gap-1 text-xs font-semibold text-rojo-300 hover:underline"><PackageX className="size-3.5" /> Ver devolución</Link>}
            >
              <div className="space-y-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Insignia estado={ESTADO_DEVOLUCION[venta.devolucion.estado]} pulso={venta.devolucion.estado === 'SOLICITADA'} />
                  <span className="font-semibold tabular-nums">{formatoBs(venta.devolucion.montoReembolso)} ({Number(venta.devolucion.porcentajeReembolso)} %) · {METODO_REEMBOLSO[venta.devolucion.metodoReembolso]}</span>
                </div>
                <p className="text-texto-suave">Vuelve a la tienda: {venta.devolucion.detalles.map((d) => `${d.cantidad} × ${d.producto.nombre}`).join(', ')}</p>
                <p className="text-texto-suave">{venta.devolucion.motivo}</p>
                <p className="text-xs text-texto-tenue">Reportado el {fechaHora(venta.devolucion.creadoEn)}{venta.devolucion.fechaResolucion && ` · Resuelto el ${fechaHora(venta.devolucion.fechaResolucion)}`}</p>
                {venta.devolucion.respuesta && <p className="text-xs text-texto-suave">Tienda: {venta.devolucion.respuesta}</p>}
              </div>
            </Seccion>
          )}
        </div>
        <div className="space-y-6">
          <Seccion titulo="Cliente" retraso={0.05}>
            <p className="font-semibold">{venta.cliente.nombre} {venta.cliente.apellido}</p>
            {venta.cliente.ci && <p className="text-sm text-texto-tenue">CI {venta.cliente.ci}</p>}
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              <a href={`tel:${venta.cliente.celular}`} className="flex items-center gap-1.5 border border-white/10 px-3 py-1.5 hover:border-rojo-500"><Phone className="size-3.5" /> {venta.cliente.celular}</a>
              <a href={`https://wa.me/591${venta.cliente.celular}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 border border-emerald-400/30 px-3 py-1.5 text-emerald-200 hover:bg-emerald-400/10">WhatsApp</a>
              <a href={`mailto:${venta.cliente.correo}`} className="flex min-w-0 items-center gap-1.5 border border-white/10 px-3 py-1.5 hover:border-rojo-500"><Mail className="size-3.5 shrink-0" /> <span className="truncate">{venta.cliente.correo}</span></a>
            </div>
          </Seccion>
          {venta.entrega && (
            <Seccion titulo="Entrega" retraso={0.15}>
              <div className="space-y-5">
                <AccionesEntrega entrega={venta.entrega} alCambiar={() => refetch()} />
                <InfoEntrega entrega={venta.entrega} />
              </div>
            </Seccion>
          )}
        </div>
      </div>

      <DialogoMotivo
        abierto={anulando}
        alCerrar={() => setAnulando(false)}
        titulo={`Anular ${venta.codigo}`}
        texto={venta.estadoPago === 'PAGADO' ? 'El pedido está pagado: quedará como reembolsado (devuélvele el dinero al cliente). El stock reservado vuelve a estar disponible.' : 'El stock reservado vuelve a estar disponible.'}
        boton="Anular pedido"
        cargando={anulandoVenta}
        alConfirmar={(motivo) => ejecutar(anular({ variables: { id: venta.id, motivo } }), `Pedido ${venta.codigo} anulado`)}
      />
      <Dialogo
        abierto={cobrando}
        alCerrar={() => setCobrando(false)}
        titulo="Registrar pago en efectivo"
        acciones={(
          <>
            <Boton variante="fantasma" onClick={() => setCobrando(false)}>Volver</Boton>
            <Boton
              cargando={registrando}
              onClick={async () => (await ejecutar(registrarEfectivo({ variables: { ventaId: venta.id, observacion: 'Cobrado en tienda.' } }), 'Pago registrado')) && setCobrando(false)}
            >
              Cobré {formatoBs(venta.montoTotal)}
            </Boton>
          </>
        )}
      >
        Confirma que recibiste <b className="text-white">{formatoBs(venta.montoTotal)}</b> en efectivo. El pedido quedará pagado.
      </Dialogo>
    </div>
  )
}
