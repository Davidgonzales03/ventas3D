import { gql } from '@apollo/client'
import { useMutation, useQuery } from '@apollo/client/react'
import { motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Ban, PackageCheck, Phone } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import emblema from '@/assets/marca/emblema.webp'
import { useAuth } from '@/auth/contexto'
import DialogoMotivo from '@/components/panel/DialogoMotivo'
import Seccion from '@/components/panel/Seccion'
import HistorialPagos from '@/components/pedido/HistorialPagos'
import Boton from '@/components/ui/Boton'
import Dialogo from '@/components/ui/Dialogo'
import Insignia from '@/components/ui/Insignia'
import { CAMPOS_PAGO } from '@/panel/campos'
import { DEPARTAMENTOS } from '@/utilidades/catalogo'
import { mensajeError } from '@/utilidades/errores'
import { ESTADO_PREVENTA, fechaCorta, fechaHora, METODO_PAGO, TIPO_ENTREGA } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

const PREVENTA = gql`
  query Preventa($id: ID!) {
    preventa(id: $id) {
      id codigo fechaReserva fechaEstimada estado metodoPago montoSubtotal costoEnvio montoTotal fechaLimitePago motivoAnulacion fechaAnulacion
      tipoEntrega nombreReceptor telefonoReceptor departamentoEnvio ciudadEnvio direccionEnvio
      cliente { id nombre apellido celular correo }
      detalles { id cantidad precioUnitario subtotal producto { id slug nombre imagenUrl } }
      pagos { ${CAMPOS_PAGO} }
      venta { id codigo }
    }
  }
`
const CONVERTIR = gql`mutation ConvertirPreventa($id: ID!) { convertirPreventa(id: $id) { id codigo } }`
const ANULAR = gql`mutation AnularPreventa($id: ID!, $motivo: String!) { anularPreventa(id: $id, motivo: $motivo) { id estado } }`

export default function PreventaDetalle() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { tienePermiso } = useAuth()
  const [convirtiendo, setConvirtiendo] = useState(false)
  const [anulando, setAnulando] = useState(false)
  const { data, loading, refetch } = useQuery(PREVENTA, { variables: { id }, fetchPolicy: 'cache-and-network' })
  const [convertir, { loading: convirtiendoPreventa }] = useMutation(CONVERTIR)
  const [anular, { loading: anulandoPreventa }] = useMutation(ANULAR)
  const preventa = data?.preventa

  if (loading && !preventa) return <div className="h-96 animate-pulse bg-negro-850" />
  if (!preventa) return <p className="text-texto-suave">La preventa no existe.</p>

  const detalle = preventa.detalles[0]
  const puedeConvertir = preventa.estado === 'CONFIRMADA' && tienePermiso('ventas.convertir_preventa')
  const puedeAnular = ['PENDIENTE_PAGO', 'CONFIRMADA'].includes(preventa.estado) && tienePermiso('ventas.anular_venta')

  async function confirmarConversion() {
    try {
      const { data: respuesta } = await convertir({ variables: { id: preventa.id } })
      toast.success(`Se creó el pedido ${respuesta.convertirPreventa.codigo}`, { description: 'Ya está pagado y listo para preparar.' })
      navigate(`/panel/pedidos/${respuesta.convertirPreventa.id}`)
    } catch (error) {
      toast.error(mensajeError(error))
      setConvirtiendo(false)
    }
  }

  async function confirmarAnulacion(motivo) {
    try {
      await anular({ variables: { id: preventa.id, motivo } })
      toast.success(`Preventa ${preventa.codigo} anulada`)
      refetch()
      return true
    } catch (error) {
      toast.error(mensajeError(error))
      return false
    }
  }

  return (
    <div className="space-y-6">
      <Link to="/panel/preventas" className="inline-flex items-center gap-2 text-sm text-texto-suave hover:text-white"><ArrowLeft className="size-4" /> Preventas</Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <motion.h1 initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} className="text-3xl uppercase">Preventa {preventa.codigo}</motion.h1>
          <p className="mt-1 text-sm text-texto-tenue">{fechaHora(preventa.fechaReserva)} · {METODO_PAGO[preventa.metodoPago]} · {TIPO_ENTREGA[preventa.tipoEntrega]}</p>
        </div>
        <Insignia estado={ESTADO_PREVENTA[preventa.estado]} pulso={preventa.estado === 'CONFIRMADA'} className="text-xs" />
      </div>

      {preventa.venta && (
        <Link to={`/panel/pedidos/${preventa.venta.id}`} className="flex items-center gap-3 border border-sky-400/30 bg-sky-400/5 p-4 text-sm hover:bg-sky-400/10">
          <PackageCheck className="size-5 text-sky-300" /> Convertida en el pedido <b>{preventa.venta.codigo}</b> <ArrowRight className="ml-auto size-4" />
        </Link>
      )}
      {preventa.motivoAnulacion && <p className="border-l-4 border-white/20 bg-negro-850 p-4 text-sm text-texto-suave">Anulada {preventa.fechaAnulacion && fechaHora(preventa.fechaAnulacion)}: {preventa.motivoAnulacion}</p>}

      {(puedeConvertir || puedeAnular) && (
        <div className="flex flex-wrap gap-2">
          {puedeConvertir && <Boton onClick={() => setConvirtiendo(true)}><PackageCheck className="size-4" /> Llegó el producto: crear pedido</Boton>}
          {puedeAnular && <Boton variante="fantasma" onClick={() => setAnulando(true)}><Ban className="size-4" /> Anular preventa</Boton>}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Seccion titulo="Producto reservado">
            <div className="flex items-center gap-4">
              <img src={detalle.producto.imagenUrl || emblema} alt="" className={`size-20 bg-negro-800 ${detalle.producto.imagenUrl ? 'object-cover' : 'object-contain p-3 opacity-30'}`} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{detalle.producto.nombre}</p>
                <p className="text-sm text-texto-tenue">{detalle.cantidad} × {formatoBs(detalle.precioUnitario)}{preventa.fechaEstimada && ` · llega aprox. ${fechaCorta(`${preventa.fechaEstimada}T00:00:00`)}`}</p>
              </div>
            </div>
            <dl className="mt-4 space-y-1.5 border-t border-white/10 pt-3 text-sm">
              <div className="flex justify-between"><dt className="text-texto-suave">Subtotal</dt><dd>{formatoBs(preventa.montoSubtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-texto-suave">Envío</dt><dd>{formatoBs(preventa.costoEnvio)}</dd></div>
              <div className="flex justify-between font-display text-xl font-black"><dt>Total</dt><dd>{formatoBs(preventa.montoTotal)}</dd></div>
            </dl>
          </Seccion>
          <Seccion titulo="Pagos" retraso={0.1}><HistorialPagos pagos={preventa.pagos} /></Seccion>
        </div>
        <div className="space-y-6">
          <Seccion titulo="Cliente" retraso={0.05}>
            <p className="font-semibold">{preventa.cliente.nombre} {preventa.cliente.apellido}</p>
            <p className="truncate text-sm text-texto-tenue">{preventa.cliente.correo}</p>
            <a href={`tel:${preventa.cliente.celular}`} className="mt-3 inline-flex items-center gap-1.5 border border-white/10 px-3 py-1.5 text-sm hover:border-rojo-500"><Phone className="size-3.5" /> {preventa.cliente.celular}</a>
          </Seccion>
          <Seccion titulo="Entrega al llegar" retraso={0.15}>
            <p className="text-sm">{TIPO_ENTREGA[preventa.tipoEntrega]}</p>
            {preventa.tipoEntrega !== 'RETIRO_TIENDA' && <p className="mt-1 text-sm text-texto-suave">{preventa.direccionEnvio}{preventa.tipoEntrega === 'ENVIO_DEPARTAMENTAL' && ` · ${preventa.ciudadEnvio}, ${DEPARTAMENTOS[preventa.departamentoEnvio]}`}</p>}
            <p className="mt-1 text-sm text-texto-suave">Recibe: {preventa.nombreReceptor} · {preventa.telefonoReceptor}</p>
          </Seccion>
        </div>
      </div>

      <Dialogo
        abierto={convirtiendo}
        alCerrar={() => setConvirtiendo(false)}
        titulo="Crear el pedido"
        acciones={(
          <>
            <Boton variante="fantasma" onClick={() => setConvirtiendo(false)}>Volver</Boton>
            <Boton cargando={convirtiendoPreventa} onClick={confirmarConversion}>Crear pedido</Boton>
          </>
        )}
      >
        Se reservará el stock que ya ingresó y se creará un pedido pagado con los datos de entrega de esta preventa. El cliente lo verá en su cuenta.
      </Dialogo>
      <DialogoMotivo
        abierto={anulando}
        alCerrar={() => setAnulando(false)}
        titulo={`Anular ${preventa.codigo}`}
        texto={preventa.estado === 'CONFIRMADA' ? 'Ya está pagada: quedará como reembolsada (devuélvele el dinero al cliente).' : 'El cliente ya no podrá pagarla.'}
        boton="Anular preventa"
        cargando={anulandoPreventa}
        alConfirmar={confirmarAnulacion}
      />
    </div>
  )
}
