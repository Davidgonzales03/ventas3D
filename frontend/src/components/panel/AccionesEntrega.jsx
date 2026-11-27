import { gql } from '@apollo/client'
import { useMutation, useQuery } from '@apollo/client/react'
import { motion } from 'motion/react'
import { CheckCheck, PackageCheck, PencilLine, Send, UserCheck } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { useAuth } from '@/auth/contexto'
import CampoArchivo from '@/components/panel/CampoArchivo'
import PanelLateral from '@/components/panel/PanelLateral'
import Boton from '@/components/ui/Boton'
import Campo from '@/components/ui/Campo'
import { mensajeError } from '@/utilidades/errores'
import { formatoBs } from '@/utilidades/formato'

const REPARTIDORES = gql`query Repartidores { repartidores { id nombreCompleto } }`
const ASIGNAR = gql`mutation AsignarRepartidor($id: ID!, $repartidorId: ID!) { asignarRepartidor(id: $id, repartidorId: $repartidorId) { id fechaAsignacion repartidor { id nombreCompleto } } }`
const ACTUALIZAR = gql`mutation ActualizarEntrega($id: ID!, $datos: ActualizarEntregaInput!) { actualizarEntrega(id: $id, datos: $datos) { id fechaEstimada observacion empresaTransportadora numeroGuia } }`
const DESPACHAR = gql`
  mutation DespacharEntrega($id: ID!, $fotoPaquete: Upload, $empresaTransportadora: String!, $numeroGuia: String!, $comprobanteEnvio: Upload) {
    despacharEntrega(id: $id, fotoPaquete: $fotoPaquete, empresaTransportadora: $empresaTransportadora, numeroGuia: $numeroGuia, comprobanteEnvio: $comprobanteEnvio) { id estado }
  }
`
const CONFIRMAR = gql`
  mutation ConfirmarEntrega($id: ID!, $evidencia: Upload, $observacion: String!, $cobrarEfectivo: Boolean!) {
    confirmarEntrega(id: $id, evidencia: $evidencia, observacion: $observacion, cobrarEfectivo: $cobrarEfectivo) { id estado montoACobrar }
  }
`

const CERRADAS = ['ENTREGADO', 'CANCELADO']

function AsignarRepartidor({ entrega, alCambiar }) {
  const { data } = useQuery(REPARTIDORES)
  const [asignar, { loading }] = useMutation(ASIGNAR)
  const [elegido, setElegido] = useState(entrega.repartidor?.id ?? '')

  async function guardar() {
    try {
      await asignar({ variables: { id: entrega.id, repartidorId: elegido } })
      toast.success('Repartidor asignado')
      alCambiar()
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  if (data && !data.repartidores.length) {
    return <p className="border border-amber-400/30 bg-amber-400/5 p-3 text-sm text-amber-200">No hay repartidores activos. Crea un usuario con el rol Repartidor en Usuarios.</p>
  }

  return (
    <div className="flex flex-wrap gap-2">
      <select value={elegido} onChange={(e) => setElegido(e.target.value)} aria-label="Repartidor" className="h-11 min-w-0 flex-1 cursor-pointer border border-white/10 bg-negro-900 px-3 text-sm outline-none focus:border-rojo-500">
        <option value="">Elegir repartidor…</option>
        {data?.repartidores.map((r) => <option key={r.id} value={r.id}>{r.nombreCompleto}</option>)}
      </select>
      <Boton variante="contorno" disabled={!elegido || elegido === entrega.repartidor?.id} cargando={loading} onClick={guardar}><UserCheck className="size-4" /> {entrega.repartidor ? 'Reasignar' : 'Asignar'}</Boton>
    </div>
  )
}

function FormularioDatos({ entrega, alTerminar }) {
  const [datos, setDatos] = useState({
    fechaEstimada: entrega.fechaEstimada ?? '',
    observacion: entrega.observacion,
    empresaTransportadora: entrega.empresaTransportadora,
    numeroGuia: entrega.numeroGuia,
  })
  const [actualizar, { loading }] = useMutation(ACTUALIZAR)
  const departamental = entrega.tipoEntrega === 'ENVIO_DEPARTAMENTAL'

  async function guardar(e) {
    e.preventDefault()
    try {
      await actualizar({ variables: { id: entrega.id, datos: { ...datos, fechaEstimada: datos.fechaEstimada || null } } })
      toast.success('Datos de la entrega guardados')
      alTerminar()
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  return (
    <form id="form-entrega" onSubmit={guardar} className="space-y-4">
      <label className="block">
        <span className="text-xs uppercase tracking-widest text-texto-tenue">Fecha estimada de entrega</span>
        <input type="date" value={datos.fechaEstimada} onChange={(e) => setDatos({ ...datos, fechaEstimada: e.target.value })} className="mt-1 h-12 w-full border border-white/10 bg-negro-950 px-3 text-sm outline-none [color-scheme:dark] focus:border-rojo-500" />
      </label>
      {departamental && (
        <>
          <Campo etiqueta="Empresa transportadora" value={datos.empresaTransportadora} onChange={(e) => setDatos({ ...datos, empresaTransportadora: e.target.value })} />
          <Campo etiqueta="Número de guía" value={datos.numeroGuia} onChange={(e) => setDatos({ ...datos, numeroGuia: e.target.value })} />
        </>
      )}
      <Campo etiqueta="Observación interna" value={datos.observacion} onChange={(e) => setDatos({ ...datos, observacion: e.target.value })} />
      <Boton type="submit" cargando={loading} className="w-full">Guardar</Boton>
    </form>
  )
}

function FormularioDespacho({ entrega, alTerminar }) {
  const departamental = entrega.tipoEntrega === 'ENVIO_DEPARTAMENTAL'
  const [foto, setFoto] = useState(null)
  const [comprobante, setComprobante] = useState(null)
  const [empresa, setEmpresa] = useState(entrega.empresaTransportadora)
  const [guia, setGuia] = useState(entrega.numeroGuia)
  const [despachar, { loading }] = useMutation(DESPACHAR)

  async function enviar(e) {
    e.preventDefault()
    try {
      await despachar({ variables: { id: entrega.id, fotoPaquete: foto, empresaTransportadora: empresa.trim(), numeroGuia: guia.trim(), comprobanteEnvio: comprobante } })
      toast.success(departamental ? 'Envío registrado' : 'Pedido en camino', { description: 'El cliente ya lo ve en su seguimiento.' })
      alTerminar()
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <CampoArchivo etiqueta="Foto del paquete (opcional)" archivo={foto} alElegir={setFoto} />
      {departamental && (
        <>
          <Campo etiqueta="Empresa transportadora" value={empresa} onChange={(e) => setEmpresa(e.target.value)} />
          <Campo etiqueta="Número de guía" value={guia} onChange={(e) => setGuia(e.target.value)} />
          <CampoArchivo etiqueta="Comprobante de envío (opcional)" aceptar="image/jpeg,image/png,image/webp,application/pdf" archivo={comprobante} alElegir={setComprobante} alto="h-24" />
        </>
      )}
      <Boton type="submit" cargando={loading} className="w-full"><Send className="size-4" /> Despachar</Boton>
    </form>
  )
}

function FormularioConfirmacion({ entrega, alTerminar }) {
  const domicilio = entrega.tipoEntrega === 'DOMICILIO_CIUDAD'
  const porCobrar = Number(entrega.montoACobrar) > 0
  const [evidencia, setEvidencia] = useState(null)
  const [observacion, setObservacion] = useState('')
  const [confirmar, { loading }] = useMutation(CONFIRMAR, { refetchQueries: ['PagosEnRevision'] })

  async function enviar(e) {
    e.preventDefault()
    try {
      await confirmar({ variables: { id: entrega.id, evidencia, observacion: observacion.trim(), cobrarEfectivo: porCobrar } })
      toast.success('¡Entrega confirmada!', { description: porCobrar ? `Se registró el cobro de ${formatoBs(entrega.montoACobrar)}.` : undefined })
      alTerminar()
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      {porCobrar && (
        <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} className="border border-amber-400/40 bg-amber-400/10 p-4">
          <p className="text-sm text-amber-200">Cobra en efectivo antes de entregar:</p>
          <p className="font-display text-3xl font-black">{formatoBs(entrega.montoACobrar)}</p>
          <p className="mt-1 text-xs text-texto-suave">Al confirmar se registra el pago automáticamente.</p>
        </motion.div>
      )}
      <CampoArchivo etiqueta={domicilio ? 'Foto de evidencia (obligatoria)' : 'Foto de evidencia (opcional)'} archivo={evidencia} alElegir={setEvidencia} />
      <Campo etiqueta="Observación (opcional)" value={observacion} onChange={(e) => setObservacion(e.target.value)} />
      <Boton type="submit" cargando={loading} disabled={domicilio && !evidencia} className="w-full"><CheckCheck className="size-4" /> {porCobrar ? 'Cobré y entregué' : 'Confirmar entrega'}</Boton>
    </form>
  )
}

const TITULOS = { datos: 'Datos de la entrega', despachar: 'Despachar pedido', confirmar: 'Confirmar entrega' }

/** Acciones de logística sobre una entrega según su estado y los permisos del usuario. */
export default function AccionesEntrega({ entrega, alCambiar }) {
  const { tienePermiso } = useAuth()
  const [abierto, setAbierto] = useState(null)
  const retiro = entrega.tipoEntrega === 'RETIRO_TIENDA'
  const cerrada = CERRADAS.includes(entrega.estado)

  const puedeAsignar = !retiro && entrega.tipoEntrega === 'DOMICILIO_CIUDAD' && ['PENDIENTE', 'EN_PREPARACION'].includes(entrega.estado) && tienePermiso('entregas.asignar_repartidor')
  const puedeEditar = !cerrada && tienePermiso('entregas.change_entrega')
  const puedeDespachar = !retiro && entrega.estado === 'EN_PREPARACION' && tienePermiso('entregas.despachar_entrega')
  const puedeConfirmar = (entrega.estado === 'DESPACHADO' || (retiro && entrega.estado === 'LISTO_PARA_RETIRO')) && (tienePermiso('entregas.despachar_entrega') || tienePermiso('entregas.change_entrega'))

  if (!puedeAsignar && !puedeEditar && !puedeDespachar && !puedeConfirmar) return null

  function terminar() {
    setAbierto(null)
    alCambiar()
  }

  return (
    <div className="space-y-3">
      {puedeAsignar && <AsignarRepartidor key={entrega.repartidor?.id ?? 'sin'} entrega={entrega} alCambiar={alCambiar} />}
      <div className="flex flex-col gap-2">
        {puedeConfirmar && <Boton className="flex-1" onClick={() => setAbierto('confirmar')}><PackageCheck className="size-4" /> {retiro ? 'Entregar al cliente' : 'Confirmar entrega'}</Boton>}
        {puedeDespachar && <Boton className="flex-1" onClick={() => setAbierto('despachar')}><Send className="size-4" /> Despachar</Boton>}
        {puedeEditar && <Boton variante="contorno" className="flex-1" onClick={() => setAbierto('datos')}><PencilLine className="size-4" /> Editar datos</Boton>}
      </div>
      <PanelLateral abierto={Boolean(abierto)} alCerrar={() => setAbierto(null)} titulo={TITULOS[abierto]} subtitulo={entrega.codigoVenta} ancho="max-w-md">
        {abierto === 'datos' && <FormularioDatos entrega={entrega} alTerminar={terminar} />}
        {abierto === 'despachar' && <FormularioDespacho entrega={entrega} alTerminar={terminar} />}
        {abierto === 'confirmar' && <FormularioConfirmacion entrega={entrega} alTerminar={terminar} />}
      </PanelLateral>
    </div>
  )
}
