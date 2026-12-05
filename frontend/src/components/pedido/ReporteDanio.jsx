import { gql } from '@apollo/client'
import { useMutation, useQuery } from '@apollo/client/react'
import { motion } from 'motion/react'
import { Check, PackageX, Send } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import Boton from '@/components/ui/Boton'
import Campo from '@/components/ui/Campo'
import CampoArchivo from '@/components/ui/CampoArchivo'
import Dialogo from '@/components/ui/Dialogo'
import Insignia from '@/components/ui/Insignia'
import { mensajeError } from '@/utilidades/errores'
import { ESTADO_DEVOLUCION, fechaHora, METODO_REEMBOLSO } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

const CONDICIONES = gql`
  query CondicionesDevolucion {
    condicionesDevolucion { horasParaReportar porcentajeReembolso diasParaDevolver ciudadTienda }
    tiendaPrincipal { nombre ubicacion }
  }
`
const SOLICITAR = gql`
  mutation SolicitarDevolucion($ventaId: ID!, $motivo: String!, $foto: Upload!, $lineas: [LineaDevolucionInput!]!, $qrCobro: Upload) {
    solicitarDevolucion(ventaId: $ventaId, motivo: $motivo, foto: $foto, lineas: $lineas, qrCobro: $qrCobro) { id estado montoReembolso }
  }
`
const INFORMAR_ENVIO = gql`
  mutation InformarEnvioDevolucion($id: ID!, $guia: String!) {
    informarEnvioDevolucion(id: $id, guia: $guia) { id guiaEnvio fechaEnvioCliente }
  }
`

function lugarTienda(datos) {
  const tienda = datos?.tiendaPrincipal
  const ciudad = datos?.condicionesDevolucion.ciudadTienda
  return [tienda?.nombre, tienda?.ubicacion, ciudad].filter(Boolean).join(', ')
}

function ProductosDevueltos({ detalles }) {
  return (
    <ul className="space-y-1 border-y border-white/10 py-3">
      {detalles.map((d) => (
        <li key={d.id} className="flex justify-between gap-3">
          <span className="min-w-0 truncate text-texto-suave">{d.cantidad} × {d.producto.nombre}</span>
          <span className="tabular-nums text-texto-tenue">{formatoBs(d.subtotal)}</span>
        </li>
      ))}
    </ul>
  )
}

/** Desde otro departamento: el cliente avisa con qué flota y encomienda mandó los productos. */
function InformarEnvio({ devolucion, alEnviar }) {
  const [guia, setGuia] = useState('')
  const [informar, { loading }] = useMutation(INFORMAR_ENVIO)

  async function enviar() {
    try {
      await informar({ variables: { id: devolucion.id, guia: guia.trim() } })
      toast.success('Gracias, te avisaremos cuando llegue')
      alEnviar()
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  return (
    <div className="space-y-2">
      <Campo etiqueta="Flota y número de encomienda" value={guia} onChange={(e) => setGuia(e.target.value)} maxLength={120} />
      <Boton variante="contorno" className="w-full" cargando={loading} disabled={guia.trim().length < 3} onClick={enviar}>
        <Send className="size-4" /> Ya lo envié
      </Boton>
    </div>
  )
}

function SiguientePaso({ devolucion, lugar, alEnviar }) {
  const monto = <b className="text-white">{formatoBs(devolucion.montoReembolso)}</b>
  const limite = <b className="text-white">{fechaHora(devolucion.fechaLimite)}</b>
  const porQr = devolucion.metodoReembolso === 'QR'

  if (devolucion.estado === 'SOLICITADA' && !porQr) {
    return <p className="text-texto-suave">Trae los productos dañados a la tienda ({lugar}) hasta el {limite}. Al confirmar el daño te entregamos {monto} en efectivo.</p>
  }
  if (devolucion.estado === 'SOLICITADA' && !devolucion.fechaEnvioCliente) {
    return (
      <div className="space-y-3">
        <p className="text-texto-suave">
          Envía los productos dañados por flota <b className="text-white">“por pagar”</b> a la tienda ({lugar}) e infórmanos el envío
          hasta el {limite}. El flete lo pagamos nosotros. Al llegar y confirmar el daño te pagamos {monto} a tu QR.
        </p>
        <InformarEnvio devolucion={devolucion} alEnviar={alEnviar} />
      </div>
    )
  }
  if (devolucion.estado === 'SOLICITADA') {
    return <p className="text-texto-suave">Enviaste los productos ({devolucion.guiaEnvio}). Cuando lleguen y confirmemos el daño te pagamos {monto} a tu QR.</p>
  }
  if (devolucion.estado === 'REEMBOLSADA') {
    return (
      <p className="text-texto-suave">
        {porQr ? <>Te pagamos {monto} a tu QR.</> : <>Te entregamos {monto} en efectivo.</>}
        {devolucion.comprobanteUrl && <> <a href={devolucion.comprobanteUrl} target="_blank" rel="noreferrer" className="text-rojo-300 hover:underline">Ver comprobante</a></>}
      </p>
    )
  }
  if (devolucion.estado === 'VENCIDA') return <p className="text-texto-suave">Venció el plazo para devolver los productos.</p>
  return <p className="text-texto-suave">La tienda revisó tu reporte y no lo aprobó.</p>
}

/** Estado de la devolución ya pedida. */
function EstadoDevolucion({ devolucion, alEnviar }) {
  const { data } = useQuery(CONDICIONES, { skip: devolucion.estado !== 'SOLICITADA' })
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Insignia estado={ESTADO_DEVOLUCION[devolucion.estado]} pulso={devolucion.estado === 'SOLICITADA'} />
        <span className="text-xs text-texto-tenue">{devolucion.fechaResolucion ? `Resuelto el ${fechaHora(devolucion.fechaResolucion)}` : `Reportado el ${fechaHora(devolucion.creadoEn)}`}</span>
      </div>
      <ProductosDevueltos detalles={devolucion.detalles} />
      <SiguientePaso devolucion={devolucion} lugar={lugarTienda(data)} alEnviar={alEnviar} />
      {['SOLICITADA', 'REEMBOLSADA'].includes(devolucion.estado) && (
        <p className="flex justify-between border-t border-white/10 pt-3">
          <span className="text-texto-suave">{METODO_REEMBOLSO[devolucion.metodoReembolso]} ({Number(devolucion.porcentajeReembolso)} % del precio)</span>
          <b className="tabular-nums">{formatoBs(devolucion.montoReembolso)}</b>
        </p>
      )}
      {devolucion.respuesta && devolucion.estado !== 'VENCIDA' && (
        <p className="border-l-2 border-white/20 pl-3 text-texto-suave">{devolucion.estado === 'RECHAZADA' ? 'Motivo: ' : 'Tienda: '}{devolucion.respuesta}</p>
      )}
    </div>
  )
}

/** Elegir qué productos (y cuántas unidades) llegaron dañados. */
function ElegirProductos({ detalles, seleccion, alCambiar }) {
  return (
    <ul className="divide-y divide-white/5 border border-white/10">
      {detalles.map((d) => {
        const cantidad = seleccion[d.id] ?? 0
        return (
          <li key={d.id} className="flex items-center gap-3 p-3 text-sm">
            <button
              type="button"
              aria-pressed={cantidad > 0}
              onClick={() => alCambiar(d.id, cantidad > 0 ? 0 : 1)}
              className={`grid size-5 shrink-0 cursor-pointer place-items-center border ${cantidad > 0 ? 'border-rojo-500 bg-rojo-500' : 'border-white/25'}`}
            >
              {cantidad > 0 && <Check className="size-3.5" />}
            </button>
            <span className="min-w-0 flex-1 truncate">{d.producto.nombre}</span>
            {d.cantidad > 1 && cantidad > 0 ? (
              <select
                value={cantidad}
                onChange={(e) => alCambiar(d.id, Number(e.target.value))}
                aria-label={`Unidades dañadas de ${d.producto.nombre}`}
                className="border border-white/10 bg-negro-950 px-2 py-1 text-sm"
              >
                {Array.from({ length: d.cantidad }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} de {d.cantidad}</option>)}
              </select>
            ) : (
              <span className="text-xs text-texto-tenue">{d.cantidad} × {formatoBs(d.precioUnitario)}</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/**
 * "¿Tu pedido llegó dañado?": el cliente elige los productos dañados y los reporta con una foto, dentro del plazo
 * desde la entrega. Si la tienda lo aprueba, devuelve solo esos productos y recibe un porcentaje de su precio:
 * en efectivo en la tienda o, si el pedido fue a otro departamento, por QR. Si ya lo reportó, muestra cómo va.
 */
export default function ReporteDanio({ pedido, alEnviar }) {
  const [abierto, setAbierto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [foto, setFoto] = useState(null)
  const [qrCobro, setQrCobro] = useState(null)
  const [seleccion, setSeleccion] = useState({})
  const { data } = useQuery(CONDICIONES, { skip: !pedido.puedeReportarDanio })
  const [solicitar, { loading }] = useMutation(SOLICITAR)

  if (pedido.devolucion) return <EstadoDevolucion devolucion={pedido.devolucion} alEnviar={alEnviar} />
  if (!pedido.puedeReportarDanio) return null

  const condiciones = data?.condicionesDevolucion
  const porQr = pedido.entrega?.tipoEntrega === 'ENVIO_DEPARTAMENTAL'
  const lineas = pedido.detalles.filter((d) => seleccion[d.id] > 0).map((d) => ({ detalleId: d.id, cantidad: seleccion[d.id] }))
  const subtotal = pedido.detalles.reduce((suma, d) => suma + Number(d.precioUnitario) * (seleccion[d.id] ?? 0), 0)
  const reembolso = condiciones && (subtotal * Number(condiciones.porcentajeReembolso)) / 100
  const completo = lineas.length > 0 && motivo.trim().length >= 10 && foto && (!porQr || qrCobro)

  async function enviar() {
    try {
      await solicitar({ variables: { ventaId: pedido.id, motivo: motivo.trim(), foto, lineas, qrCobro: porQr ? qrCobro : null } })
      toast.success('Recibimos tu reporte', {
        description: porQr ? 'Envía los productos dañados por flota y avísanos con qué encomienda.' : 'Trae los productos dañados a la tienda para recibir tu reembolso.',
      })
      setAbierto(false)
      alEnviar()
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  return (
    <>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3 text-sm">
        <p className="text-texto-suave">
          Si algún producto llegó dañado, repórtalo antes del <b className="text-white">{fechaHora(pedido.plazoReporteDanio)}</b>.
        </p>
        <Boton variante="contorno" className="w-full" onClick={() => setAbierto(true)}><PackageX className="size-4" /> Reportar producto dañado</Boton>
      </motion.div>

      <Dialogo
        abierto={abierto}
        alCerrar={() => setAbierto(false)}
        titulo="Reportar producto dañado"
        acciones={(
          <>
            <Boton variante="fantasma" onClick={() => setAbierto(false)}>Volver</Boton>
            <Boton cargando={loading} disabled={!completo} onClick={enviar}>Enviar reporte</Boton>
          </>
        )}
      >
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-sm text-texto-suave">¿Qué productos llegaron dañados?</p>
            <ElegirProductos detalles={pedido.detalles} seleccion={seleccion} alCambiar={(id, cantidad) => setSeleccion((s) => ({ ...s, [id]: cantidad }))} />
          </div>
          {condiciones && (
            <p className="border border-amber-400/30 bg-amber-400/5 p-3 text-sm text-amber-100">
              {porQr
                ? <>Envía solo los productos dañados por flota “por pagar” a la tienda ({lugarTienda(data)}) dentro de {condiciones.diasParaDevolver} días; el flete lo pagamos nosotros. Al confirmar el daño te pagamos por QR </>
                : <>Trae solo los productos dañados a la tienda ({lugarTienda(data)}) dentro de {condiciones.diasParaDevolver} días. Al confirmar el daño te entregamos en efectivo </>}
              el {Number(condiciones.porcentajeReembolso)} % de su precio (el envío no se reembolsa)
              {lineas.length > 0 && <>: <b>{formatoBs(reembolso)}</b></>}.
            </p>
          )}
          <label className="block text-sm">
            <span className="mb-1.5 block text-texto-suave">¿Qué daño tiene?</span>
            <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={500} placeholder="Ej.: la pantalla llegó rajada en la esquina inferior" className="w-full border border-white/10 bg-negro-950 p-3 text-sm text-white outline-none focus:border-rojo-500" />
          </label>
          <CampoArchivo etiqueta="Foto donde se vea el daño" archivo={foto} alElegir={setFoto} ayuda="JPG, PNG o WEBP, hasta 5 MB" />
          {porQr && (
            <CampoArchivo etiqueta="Tu QR de cobro (donde recibes el reembolso)" archivo={qrCobro} alElegir={setQrCobro} ayuda="Imagen del QR de tu banco, JPG, PNG o WEBP" />
          )}
        </div>
      </Dialogo>
    </>
  )
}
