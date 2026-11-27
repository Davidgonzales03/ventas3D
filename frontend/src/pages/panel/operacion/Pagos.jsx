import { gql } from '@apollo/client'
import { useMutation, useQuery } from '@apollo/client/react'
import { motion } from 'motion/react'
import { CheckCircle2, ExternalLink, FileText, ShieldAlert, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { useAuth } from '@/auth/contexto'
import DialogoMotivo from '@/components/panel/DialogoMotivo'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import { Pestanas, Selector } from '@/components/panel/Filtros'
import PanelLateral from '@/components/panel/PanelLateral'
import Tabla from '@/components/panel/Tabla'
import Boton from '@/components/ui/Boton'
import Insignia from '@/components/ui/Insignia'
import { POR_PAGINA, useFiltrosURL } from '@/panel/useFiltrosURL'
import { mensajeError } from '@/utilidades/errores'
import { ESTADO_PAGO, fechaHora, METODO_PAGO } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

const PAGOS = gql`
  query Pagos($filtro: FiltroPago, $pagination: OffsetPaginationInput) {
    pagos(filtro: $filtro, pagination: $pagination) {
      totalCount
      results {
        id fechaPago fechaVerificacion monto metodo estado referenciaBancaria referenciaExterna observacion comprobanteUrl
        codigoDocumento ventaId preventaId gestionadoPor { id nombreCompleto }
      }
    }
    cantidadPagosEnRevision
  }
`
const VERIFICAR = gql`mutation VerificarPago($id: ID!) { verificarPago(id: $id) { id estado fechaVerificacion } }`
const RECHAZAR = gql`mutation RechazarPago($id: ID!, $motivo: String!) { rechazarPago(id: $id, motivo: $motivo) { id estado observacion } }`

const PESTANAS = [
  { valor: 'PENDIENTE', texto: 'En revisión' },
  { valor: 'VERIFICADO', texto: 'Verificados' },
  { valor: 'RECHAZADO', texto: 'Rechazados' },
  { valor: 'TODOS', texto: 'Todos' },
]

function VistaComprobante({ url }) {
  if (!url) return <p className="border border-dashed border-white/10 p-6 text-center text-sm text-texto-tenue">Pago sin comprobante (efectivo).</p>
  const esPdf = /\.pdf$/i.test(url)
  return (
    <div className="space-y-2">
      <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.15 }} className="overflow-hidden border border-white/10 bg-negro-950">
        {esPdf ? <iframe src={url} title="Comprobante" className="h-[60vh] w-full" /> : <img src={url} alt="Comprobante de pago" className="max-h-[60vh] w-full object-contain" />}
      </motion.div>
      <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs text-texto-suave hover:text-white">
        {esPdf ? <FileText className="size-3.5" /> : <ExternalLink className="size-3.5" />} Abrir en otra pestaña
      </a>
    </div>
  )
}

function DetallePago({ pago, alTerminar }) {
  const { tienePermiso } = useAuth()
  const [rechazando, setRechazando] = useState(false)
  const opciones = { refetchQueries: ['PagosEnRevision'], awaitRefetchQueries: false }
  const [verificar, { loading: verificando }] = useMutation(VERIFICAR, opciones)
  const [rechazar, { loading: rechazandoPago }] = useMutation(RECHAZAR, opciones)
  const enRevision = pago.estado === 'PENDIENTE' && tienePermiso('pagos.verificar_pago')
  const enlace = pago.ventaId ? `/panel/pedidos/${pago.ventaId}` : `/panel/preventas/${pago.preventaId}`

  async function confirmarVerificacion() {
    try {
      await verificar({ variables: { id: pago.id } })
      toast.success(`Pago de ${pago.codigoDocumento} verificado`, { description: 'El pedido quedó confirmado y pagado.' })
      alTerminar()
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  async function confirmarRechazo(motivo) {
    try {
      await rechazar({ variables: { id: pago.id, motivo } })
      toast.success('Comprobante rechazado', { description: 'El cliente verá el motivo y podrá enviar otro.' })
      alTerminar()
      return true
    } catch (error) {
      toast.error(mensajeError(error))
      return false
    }
  }

  return (
    <>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-display text-3xl font-black">{formatoBs(pago.monto)}</p>
            <p className="text-sm text-texto-suave">{METODO_PAGO[pago.metodo]} · {fechaHora(pago.fechaPago)}</p>
          </div>
          <Insignia estado={ESTADO_PAGO[pago.estado]} pulso={pago.estado === 'PENDIENTE'} className="text-xs" />
        </div>
        <dl className="grid grid-cols-2 gap-3 border-y border-white/5 py-4 text-sm">
          <div><dt className="text-xs text-texto-tenue">Documento</dt><dd><Link to={enlace} className="font-semibold text-rojo-300 hover:underline">{pago.codigoDocumento}</Link></dd></div>
          <div><dt className="text-xs text-texto-tenue">Referencia bancaria</dt><dd>{pago.referenciaBancaria || '—'}</dd></div>
          {pago.gestionadoPor && <div><dt className="text-xs text-texto-tenue">Revisado por</dt><dd>{pago.gestionadoPor.nombreCompleto}</dd></div>}
          {pago.fechaVerificacion && <div><dt className="text-xs text-texto-tenue">Fecha de revisión</dt><dd>{fechaHora(pago.fechaVerificacion)}</dd></div>}
          {pago.observacion && <div className="col-span-2"><dt className="text-xs text-texto-tenue">Observación</dt><dd>{pago.observacion}</dd></div>}
        </dl>
        <VistaComprobante url={pago.comprobanteUrl} />
        {enRevision && (
          <div className="flex flex-wrap gap-3 pt-2">
            <Boton cargando={verificando} onClick={confirmarVerificacion} className="flex-1 bg-emerald-600! shadow-none! hover:bg-emerald-500!"><CheckCircle2 className="size-4" /> Verificar pago</Boton>
            <Boton variante="contorno" onClick={() => setRechazando(true)} className="flex-1"><XCircle className="size-4" /> Rechazar</Boton>
          </div>
        )}
      </div>
      <DialogoMotivo
        abierto={rechazando}
        alCerrar={() => setRechazando(false)}
        titulo="Rechazar comprobante"
        texto="El cliente verá este motivo y podrá subir otro comprobante."
        etiqueta="Motivo del rechazo"
        boton="Rechazar"
        cargando={rechazandoPago}
        alConfirmar={confirmarRechazo}
      />
    </>
  )
}

const POR_DEVOLVER = gql`
  query ComprasPorDevolver {
    comprasPorDevolver { id montoTotal observacion creadoEn cliente { id nombre apellido celular correo } }
  }
`

/** Pagos en línea que llegaron cuando ya no había stock: no hay pedido y hay que devolver el dinero. */
function ComprasPorDevolver() {
  const { data } = useQuery(POR_DEVOLVER, { fetchPolicy: 'cache-and-network', pollInterval: 60000 })
  const compras = data?.comprasPorDevolver ?? []
  if (!compras.length) return null
  return (
    <motion.section initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="mb-6 border border-amber-400/40 bg-amber-400/5 p-4">
      <p className="mb-3 flex items-center gap-2 font-display text-sm font-bold uppercase text-amber-200"><ShieldAlert className="size-5" /> Pagos por devolver ({compras.length})</p>
      <ul className="space-y-2 text-sm">
        {compras.map((c) => (
          <li key={c.id} className="border-t border-white/10 pt-2">
            <b>{formatoBs(c.montoTotal)}</b> · {c.cliente.nombre} {c.cliente.apellido} · {c.cliente.celular || c.cliente.correo} · {fechaHora(c.creadoEn)}
            <span className="block text-xs text-texto-tenue">{c.observacion}</span>
          </li>
        ))}
      </ul>
    </motion.section>
  )
}

export default function Pagos() {
  const [filtros, cambiar, pagina] = useFiltrosURL({ estado: 'PENDIENTE' })
  const [elegido, setElegido] = useState(null)
  const filtro = { ...(filtros.estado !== 'TODOS' && { estado: filtros.estado }), ...(filtros.metodo && { metodo: filtros.metodo }) }
  const { data, previousData, loading, refetch } = useQuery(PAGOS, {
    variables: { filtro, pagination: { offset: (pagina - 1) * POR_PAGINA, limit: POR_PAGINA } },
    fetchPolicy: 'cache-and-network',
    pollInterval: 30000,
  })
  const datos = data ?? previousData
  const pestanas = PESTANAS.map((p) => (p.valor === 'PENDIENTE' ? { ...p, contador: datos?.cantidadPagosEnRevision } : p))

  const columnas = [
    { titulo: 'Documento', principal: true, celda: (p) => <span className="font-display font-bold">{p.codigoDocumento}</span> },
    { titulo: 'Monto', celda: (p) => <span className="font-semibold tabular-nums">{formatoBs(p.monto)}</span> },
    { titulo: 'Método', celda: (p) => METODO_PAGO[p.metodo] },
    { titulo: 'Fecha', celda: (p) => <span className="text-texto-suave">{fechaHora(p.fechaPago)}</span> },
    { titulo: 'Referencia', celda: (p) => <span className="text-texto-suave">{p.referenciaBancaria || '—'}</span> },
    { titulo: 'Estado', celda: (p) => <Insignia estado={ESTADO_PAGO[p.estado]} pulso={p.estado === 'PENDIENTE'} /> },
  ]

  return (
    <>
      <EncabezadoPanel titulo="Pagos" texto="Revisa los comprobantes QR que envían los clientes.">
        <Selector etiqueta="Método" valor={filtros.metodo} alCambiar={(metodo) => cambiar({ metodo })} opciones={METODO_PAGO} />
      </EncabezadoPanel>
      <ComprasPorDevolver />
      <Pestanas id="pagos" opciones={pestanas} valor={filtros.estado} alCambiar={(estado) => cambiar({ estado })} />
      <Tabla
        columnas={columnas}
        filas={datos?.pagos.results}
        cargando={loading}
        alAbrir={setElegido}
        vacio={filtros.estado === 'PENDIENTE' ? 'No hay comprobantes esperando revisión. ¡Todo al día!' : undefined}
        total={datos?.pagos.totalCount}
        pagina={pagina}
        alCambiarPagina={(p) => cambiar({ pagina: p })}
      />
      <PanelLateral abierto={Boolean(elegido)} alCerrar={() => setElegido(null)} titulo="Pago" subtitulo={elegido?.codigoDocumento}>
        {elegido && <DetallePago pago={elegido} alTerminar={() => { setElegido(null); refetch() }} />}
      </PanelLateral>
    </>
  )
}
