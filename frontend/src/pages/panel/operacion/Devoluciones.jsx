import { gql } from '@apollo/client'
import { useMutation, useQuery } from '@apollo/client/react'
import { motion } from 'motion/react'
import { Banknote, ExternalLink, QrCode, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { useAuth } from '@/auth/contexto'
import DialogoMotivo from '@/components/panel/DialogoMotivo'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import { Pestanas } from '@/components/panel/Filtros'
import PanelLateral from '@/components/panel/PanelLateral'
import Tabla from '@/components/panel/Tabla'
import Boton from '@/components/ui/Boton'
import Campo from '@/components/ui/Campo'
import CampoArchivo from '@/components/ui/CampoArchivo'
import Dialogo from '@/components/ui/Dialogo'
import Insignia from '@/components/ui/Insignia'
import { POR_PAGINA, useFiltrosURL } from '@/panel/useFiltrosURL'
import { mensajeError } from '@/utilidades/errores'
import { ESTADO_DEVOLUCION, fechaHora, METODO_REEMBOLSO } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

const CAMPOS_DEVOLUCION = `
  id estado motivo fotoUrl porcentajeReembolso montoReembolso montoPagado metodoReembolso qrCobroUrl fechaLimite
  guiaEnvio fechaEnvioCliente costoFlete comprobanteUrl respuesta fechaResolucion creadoEn
  ventaId codigoVenta cliente { id nombre apellido celular correo } gestionadoPor { id nombreCompleto }
  detalles { id cantidad precioUnitario subtotal producto { id codigo nombre } }
`
const DEVOLUCIONES = gql`
  query Devoluciones($estado: EstadoDevolucion, $pagination: OffsetPaginationInput) {
    devoluciones(estado: $estado, pagination: $pagination) { totalCount results { ${CAMPOS_DEVOLUCION} } }
    cantidadDevolucionesPorRevisar
  }
`
const REEMBOLSAR = gql`
  mutation ReembolsarDevolucion($id: ID!, $observacion: String!, $comprobante: Upload, $costoFlete: Decimal) {
    reembolsarDevolucion(id: $id, observacion: $observacion, comprobante: $comprobante, costoFlete: $costoFlete) { ${CAMPOS_DEVOLUCION} }
  }
`
const RECHAZAR = gql`mutation RechazarDevolucion($id: ID!, $motivo: String!) { rechazarDevolucion(id: $id, motivo: $motivo) { ${CAMPOS_DEVOLUCION} } }`

const PESTANAS = [
  { valor: 'SOLICITADA', texto: 'Por revisar' },
  { valor: 'REEMBOLSADA', texto: 'Reembolsadas' },
  { valor: 'RECHAZADA', texto: 'Rechazadas' },
  { valor: 'VENCIDA', texto: 'Vencidas' },
  { valor: 'TODOS', texto: 'Todas' },
]

/** Reembolso por QR (envío a otro departamento): estado en que llegó, comprobante del pago y flete pagado. */
function DialogoReembolsoQr({ devolucion, abierto, alCerrar, alConfirmar, cargando }) {
  const [observacion, setObservacion] = useState('')
  const [comprobante, setComprobante] = useState(null)
  const [flete, setFlete] = useState('')
  const monto = formatoBs(devolucion.montoReembolso)

  async function confirmar() {
    const ok = await alConfirmar({ observacion: observacion.trim(), comprobante, costoFlete: flete === '' ? null : flete })
    if (ok) alCerrar()
  }

  return (
    <Dialogo
      abierto={abierto}
      alCerrar={alCerrar}
      titulo={`Pagar ${monto} por QR`}
      acciones={(
        <>
          <Boton variante="fantasma" onClick={alCerrar}>Volver</Boton>
          <Boton cargando={cargando} disabled={!observacion.trim() || !comprobante} onClick={confirmar}>Confirmar reembolso</Boton>
        </>
      )}
    >
      <div className="space-y-4">
        <p>Confirma que los productos llegaron con el daño, paga {monto} al QR del cliente y adjunta el comprobante. El producto no vuelve al stock.</p>
        {devolucion.qrCobroUrl && (
          <a href={devolucion.qrCobroUrl} target="_blank" rel="noreferrer" className="block border border-white/10 bg-negro-950">
            <img src={devolucion.qrCobroUrl} alt="QR de cobro del cliente" className="mx-auto max-h-56 object-contain" />
          </a>
        )}
        <label className="block">
          <span className="text-xs uppercase tracking-widest text-texto-tenue">Estado en que llegó el producto</span>
          <textarea value={observacion} onChange={(e) => setObservacion(e.target.value)} rows={2} className="mt-1 w-full border border-white/10 bg-negro-950 p-3 text-sm text-white outline-none focus:border-rojo-500" />
        </label>
        <CampoArchivo etiqueta="Comprobante del pago QR" aceptar="image/jpeg,image/png,image/webp,application/pdf" archivo={comprobante} alElegir={setComprobante} alto="h-24" ayuda="Imagen o PDF, hasta 5 MB" />
        <Campo etiqueta="Flete del envío de vuelta (Bs, opcional)" tipo="number" min="0" step="0.01" value={flete} onChange={(e) => setFlete(e.target.value)} />
      </div>
    </Dialogo>
  )
}

function DetalleDevolucion({ devolucion, alTerminar }) {
  const { tienePermiso } = useAuth()
  const [accion, setAccion] = useState(null)
  const [reembolsar, { loading: reembolsando }] = useMutation(REEMBOLSAR)
  const [rechazar, { loading: rechazando }] = useMutation(RECHAZAR)
  const puedeResolver = tienePermiso('ventas.resolver_devolucion') && devolucion.estado === 'SOLICITADA'
  const porQr = devolucion.metodoReembolso === 'QR'
  const monto = formatoBs(devolucion.montoReembolso)
  const c = devolucion.cliente

  async function ejecutar(promesa, exito) {
    try {
      await promesa
      toast.success(exito)
      setAccion(null)
      alTerminar()
      return true
    } catch (error) {
      toast.error(mensajeError(error))
      return false
    }
  }

  const reembolsoEfectivo = (texto) => ejecutar(reembolsar({ variables: { id: devolucion.id, observacion: texto } }), `Reembolso de ${monto} registrado`)
  const reembolsoQr = (datos) => ejecutar(reembolsar({ variables: { id: devolucion.id, ...datos } }), `Reembolso de ${monto} registrado`)
  const rechazo = (texto) => ejecutar(rechazar({ variables: { id: devolucion.id, motivo: texto } }), 'Devolución rechazada')

  return (
    <>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-display text-3xl font-black">{monto}</p>
            <p className="text-sm text-texto-suave">{METODO_REEMBOLSO[devolucion.metodoReembolso]}: {Number(devolucion.porcentajeReembolso)} % del precio de los productos dañados</p>
          </div>
          <Insignia estado={ESTADO_DEVOLUCION[devolucion.estado]} pulso={devolucion.estado === 'SOLICITADA'} className="text-xs" />
        </div>
        <div>
          <p className="mb-1.5 text-xs text-texto-tenue">Vuelven a la tienda</p>
          <ul className="divide-y divide-white/5 border-y border-white/5 text-sm">
            {devolucion.detalles.map((d) => (
              <li key={d.id} className="flex justify-between gap-3 py-2">
                <span className="min-w-0 truncate">{d.cantidad} × {d.producto.nombre} <span className="text-xs text-texto-tenue">{d.producto.codigo}</span></span>
                <span className="tabular-nums text-texto-suave">{formatoBs(d.subtotal)}</span>
              </li>
            ))}
          </ul>
        </div>
        <dl className="grid grid-cols-2 gap-3 border-b border-white/5 pb-4 text-sm">
          <div><dt className="text-xs text-texto-tenue">Pedido</dt><dd><Link to={`/panel/pedidos/${devolucion.ventaId}`} className="font-semibold text-rojo-300 hover:underline">{devolucion.codigoVenta}</Link> <span className="text-xs text-texto-tenue">({formatoBs(devolucion.montoPagado)})</span></dd></div>
          <div><dt className="text-xs text-texto-tenue">Reportado</dt><dd>{fechaHora(devolucion.creadoEn)}</dd></div>
          <div><dt className="text-xs text-texto-tenue">Cliente</dt><dd>{c.nombre} {c.apellido}</dd></div>
          <div><dt className="text-xs text-texto-tenue">Contacto</dt><dd>{c.celular || c.correo}</dd></div>
          {devolucion.estado === 'SOLICITADA' && (
            <div><dt className="text-xs text-texto-tenue">{porQr ? 'Plazo para enviarlo' : 'Plazo para traerlo'}</dt><dd>{fechaHora(devolucion.fechaLimite)}</dd></div>
          )}
          {porQr && (
            <div><dt className="text-xs text-texto-tenue">Envío del cliente</dt><dd>{devolucion.fechaEnvioCliente ? `${devolucion.guiaEnvio} · ${fechaHora(devolucion.fechaEnvioCliente)}` : 'Todavía no lo envió'}</dd></div>
          )}
          <div className="col-span-2"><dt className="text-xs text-texto-tenue">Daño según el cliente</dt><dd>{devolucion.motivo}</dd></div>
          {devolucion.respuesta && (
            <div className="col-span-2"><dt className="text-xs text-texto-tenue">{devolucion.estado === 'REEMBOLSADA' ? 'Estado en que llegó' : 'Motivo'}</dt><dd>{devolucion.respuesta}</dd></div>
          )}
          {devolucion.costoFlete != null && <div><dt className="text-xs text-texto-tenue">Flete pagado</dt><dd>{formatoBs(devolucion.costoFlete)}</dd></div>}
          {devolucion.comprobanteUrl && (
            <div><dt className="text-xs text-texto-tenue">Comprobante</dt><dd><a href={devolucion.comprobanteUrl} target="_blank" rel="noreferrer" className="text-rojo-300 hover:underline">Ver pago QR</a></dd></div>
          )}
          {devolucion.gestionadoPor && <div><dt className="text-xs text-texto-tenue">Atendido por</dt><dd>{devolucion.gestionadoPor.nombreCompleto}</dd></div>}
          {devolucion.fechaResolucion && <div><dt className="text-xs text-texto-tenue">{ESTADO_DEVOLUCION[devolucion.estado].texto}</dt><dd>{fechaHora(devolucion.fechaResolucion)}</dd></div>}
        </dl>
        <div className="space-y-2">
          <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.15 }} className="overflow-hidden border border-white/10 bg-negro-950">
            <img src={devolucion.fotoUrl} alt="Foto del daño enviada por el cliente" className="max-h-[55vh] w-full object-contain" />
          </motion.div>
          <a href={devolucion.fotoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs text-texto-suave hover:text-white"><ExternalLink className="size-3.5" /> Abrir en otra pestaña</a>
        </div>
        {puedeResolver && (
          <div className="space-y-2 pt-2">
            <p className="text-xs text-texto-tenue">{porQr ? 'Cuando lleguen los productos por flota (paga el flete al recibirlos):' : 'Cuando el cliente traiga los productos a la tienda:'}</p>
            <div className="flex flex-wrap gap-3">
              <Boton onClick={() => setAccion('reembolsar')} className="flex-1 bg-emerald-600! shadow-none! hover:bg-emerald-500!">
                {porQr ? <QrCode className="size-4" /> : <Banknote className="size-4" />} {porQr ? `Pagar ${monto} por QR` : `Entregar ${monto}`}
              </Boton>
              <Boton variante="contorno" onClick={() => setAccion('rechazar')} className="flex-1"><XCircle className="size-4" /> Rechazar</Boton>
            </div>
          </div>
        )}
      </div>
      {accion === 'reembolsar' && porQr && (
        <DialogoReembolsoQr devolucion={devolucion} abierto alCerrar={() => setAccion(null)} alConfirmar={reembolsoQr} cargando={reembolsando} />
      )}
      {accion === 'reembolsar' && !porQr && (
        <DialogoMotivo
          abierto
          alCerrar={() => setAccion(null)}
          titulo={`Entregar ${monto} en efectivo`}
          texto={`Confirma que los productos llegaron a la tienda con el daño y entrega ${monto} en efectivo al cliente. El producto no vuelve al stock.`}
          etiqueta="Estado en que llegó el producto"
          boton="Confirmar reembolso"
          cargando={reembolsando}
          alConfirmar={reembolsoEfectivo}
        />
      )}
      {accion === 'rechazar' && (
        <DialogoMotivo
          abierto
          alCerrar={() => setAccion(null)}
          titulo="Rechazar devolución"
          texto="El cliente verá este motivo en su pedido."
          etiqueta="Motivo del rechazo"
          boton="Rechazar"
          cargando={rechazando}
          alConfirmar={rechazo}
        />
      )}
    </>
  )
}

export default function Devoluciones() {
  const [filtros, cambiar, pagina] = useFiltrosURL({ estado: 'SOLICITADA' })
  const [elegido, setElegido] = useState(null)
  const { data, previousData, loading, refetch } = useQuery(DEVOLUCIONES, {
    variables: {
      ...(filtros.estado !== 'TODOS' && { estado: filtros.estado }),
      pagination: { offset: (pagina - 1) * POR_PAGINA, limit: POR_PAGINA },
    },
    fetchPolicy: 'cache-and-network',
    pollInterval: 30000,
  })
  const datos = data ?? previousData
  const pestanas = PESTANAS.map((p) => (p.valor === 'SOLICITADA' ? { ...p, contador: datos?.cantidadDevolucionesPorRevisar } : p))

  const columnas = [
    { titulo: 'Pedido', principal: true, celda: (d) => <span className="font-display font-bold">{d.codigoVenta}</span> },
    { titulo: 'Cliente', celda: (d) => `${d.cliente.nombre} ${d.cliente.apellido}` },
    { titulo: 'Productos', celda: (d) => <span className="text-texto-suave">{d.detalles.map((x) => `${x.cantidad} × ${x.producto.nombre}`).join(', ')}</span> },
    { titulo: 'Reembolso', celda: (d) => <span className="font-semibold tabular-nums">{formatoBs(d.montoReembolso)} <span className="text-xs font-normal text-texto-tenue">{d.metodoReembolso === 'QR' ? 'QR' : 'efectivo'}</span></span> },
    { titulo: 'Plazo', celda: (d) => <span className="text-texto-suave">{d.estado === 'SOLICITADA' ? (d.fechaEnvioCliente ? 'En camino' : fechaHora(d.fechaLimite)) : '—'}</span> },
    { titulo: 'Estado', celda: (d) => <Insignia estado={ESTADO_DEVOLUCION[d.estado]} pulso={d.estado === 'SOLICITADA'} /> },
  ]

  return (
    <>
      <EncabezadoPanel titulo="Devoluciones" texto="Productos que llegaron dañados: vuelven solo esos y se reembolsa en efectivo en la tienda o, desde otro departamento, por QR." />
      <Pestanas id="devoluciones" opciones={pestanas} valor={filtros.estado} alCambiar={(estado) => cambiar({ estado })} />
      <Tabla
        columnas={columnas}
        filas={datos?.devoluciones.results}
        cargando={loading}
        alAbrir={setElegido}
        vacio={filtros.estado === 'SOLICITADA' ? 'Ningún cliente reportó productos dañados. ¡Todo al día!' : undefined}
        total={datos?.devoluciones.totalCount}
        pagina={pagina}
        alCambiarPagina={(p) => cambiar({ pagina: p })}
      />
      <PanelLateral abierto={Boolean(elegido)} alCerrar={() => setElegido(null)} titulo="Devolución" subtitulo={elegido?.codigoVenta}>
        {elegido && <DetalleDevolucion devolucion={elegido} alTerminar={() => { setElegido(null); refetch() }} />}
      </PanelLateral>
    </>
  )
}
