import { gql } from '@apollo/client'
import { useMutation, useQuery } from '@apollo/client/react'
import { Ban, Plus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { useAuth } from '@/auth/contexto'
import DialogoMotivo from '@/components/panel/DialogoMotivo'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import { RangoFechas, Selector } from '@/components/panel/Filtros'
import Interruptor from '@/components/panel/Interruptor'
import LineasProductos from '@/components/panel/LineasProductos'
import NumeroAnimado from '@/components/panel/NumeroAnimado'
import PanelLateral from '@/components/panel/PanelLateral'
import Tabla from '@/components/panel/Tabla'
import Boton from '@/components/ui/Boton'
import Campo from '@/components/ui/Campo'
import Insignia from '@/components/ui/Insignia'
import AvisoError from '@/pages/acceso/AvisoError'
import { lineaNueva, lineasParaBackend, validarLineas } from '@/panel/lineas'
import { filtroParaBackend, POR_PAGINA, useFiltrosURL } from '@/panel/useFiltrosURL'
import { mensajeError } from '@/utilidades/errores'
import { fechaHora } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

const COMPRAS = gql`
  query Compras($filtro: FiltroCompra, $pagination: OffsetPaginationInput) {
    compras(filtro: $filtro, pagination: $pagination) {
      totalCount
      results {
        id codigo fecha total estado observacion totalUnidades fechaAnulacion motivoAnulacion
        proveedor { id empresa } usuario { id nombreCompleto } anuladoPor { id nombreCompleto }
        detalles { id cantidad precioUnitario subtotal control { id producto { id codigo nombre } almacen { id nombre } } }
      }
    }
    proveedores { id empresa }
    almacenes { id nombre }
  }
`
const CREAR = gql`mutation CrearCompra($datos: CompraInput!) { crearCompra(datos: $datos) { id codigo total } }`
const ANULAR = gql`mutation AnularCompra($id: ID!, $motivo: String!) { anularCompra(id: $id, motivo: $motivo) { id estado } }`

const ESTADO_COMPRA = {
  REGISTRADO: { texto: 'Registrada', color: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300' },
  ANULADO: { texto: 'Anulada', color: 'border-white/15 bg-white/5 text-texto-suave' },
}

function NuevaCompra({ proveedores, almacenes, alTerminar }) {
  const [proveedorId, setProveedorId] = useState('')
  const [observacion, setObservacion] = useState('')
  const [actualizarPrecio, setActualizarPrecio] = useState(true)
  const [lineas, setLineas] = useState(() => [lineaNueva(almacenes[0]?.id)])
  const [error, setError] = useState('')
  const [crear, { loading }] = useMutation(CREAR, { refetchQueries: ['AlertasStock'] })
  const total = lineas.reduce((t, l) => t + (Number(l.cantidad) || 0) * (Number(l.precio) || 0), 0)

  async function guardar(e) {
    e.preventDefault()
    const problema = !proveedorId ? 'Elige el proveedor.' : validarLineas(lineas, true)
    setError(problema ?? '')
    if (problema) return
    try {
      const { data } = await crear({ variables: { datos: { proveedorId, observacion: observacion.trim(), actualizarPrecioCompra: actualizarPrecio, detalles: lineasParaBackend(lineas, true) } } })
      toast.success(`Compra ${data.crearCompra.codigo} registrada`, { description: `Stock actualizado · ${formatoBs(data.crearCompra.total)}` })
      alTerminar()
    } catch (err) {
      setError(mensajeError(err))
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <AvisoError mensaje={error} />
      <select value={proveedorId} onChange={(e) => setProveedorId(e.target.value)} aria-label="Proveedor" className="h-12 w-full cursor-pointer border border-white/10 bg-negro-900 px-3 text-sm outline-none focus:border-rojo-500">
        <option value="">Proveedor…</option>
        {proveedores.map((p) => <option key={p.id} value={p.id}>{p.empresa}</option>)}
      </select>
      <LineasProductos lineas={lineas} alCambiar={setLineas} almacenes={almacenes} conPrecio />
      <Campo etiqueta="Observación (n.º de factura, etc.)" value={observacion} onChange={(e) => setObservacion(e.target.value)} />
      <div className="flex items-center justify-between gap-4 border border-white/10 bg-negro-900 px-4 py-3">
        <span className="text-sm">Actualizar el precio de compra de los productos<span className="block text-xs text-texto-tenue">Con el precio de esta compra.</span></span>
        <Interruptor activo={actualizarPrecio} alCambiar={setActualizarPrecio} etiqueta="Actualizar precio de compra" />
      </div>
      <div className="flex items-end justify-between border-t border-white/10 pt-4">
        <span className="text-sm text-texto-suave">Total</span>
        <span className="font-display text-3xl font-black"><NumeroAnimado valor={total} formato={formatoBs} /></span>
      </div>
      <Boton type="submit" cargando={loading} className="w-full">Registrar compra</Boton>
    </form>
  )
}

function DetalleCompra({ compra, alAnular }) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-display text-3xl font-black">{formatoBs(compra.total)}</p>
          <p className="text-sm text-texto-tenue">{compra.proveedor.empresa} · {fechaHora(compra.fecha)} · {compra.usuario.nombreCompleto}</p>
        </div>
        <Insignia estado={ESTADO_COMPRA[compra.estado]} className="text-xs" />
      </div>
      {compra.observacion && <p className="border-l-2 border-white/15 pl-3 text-sm text-texto-suave">{compra.observacion}</p>}
      {compra.estado === 'ANULADO' && <p className="bg-white/5 p-3 text-sm text-texto-suave">Anulada {fechaHora(compra.fechaAnulacion)} por {compra.anuladoPor?.nombreCompleto}: {compra.motivoAnulacion}</p>}
      <ul className="divide-y divide-white/5 border-y border-white/5">
        {compra.detalles.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-3 py-3 text-sm">
            <span className="min-w-0"><b className="block truncate">{d.control.producto.nombre}</b><span className="text-xs text-texto-tenue">{d.cantidad} × {formatoBs(d.precioUnitario)} · {d.control.almacen.nombre}</span></span>
            <span className="font-semibold tabular-nums">{formatoBs(d.subtotal)}</span>
          </li>
        ))}
      </ul>
      {alAnular && <Boton variante="contorno" onClick={alAnular} className="w-full"><Ban className="size-4" /> Anular compra</Boton>}
    </div>
  )
}

export default function Compras() {
  const { tienePermiso } = useAuth()
  const [filtros, cambiar, pagina] = useFiltrosURL()
  const [nueva, setNueva] = useState(false)
  const [elegida, setElegida] = useState(null)
  const [anulando, setAnulando] = useState(false)
  const { data, previousData, loading, refetch } = useQuery(COMPRAS, {
    variables: { filtro: filtroParaBackend(filtros, ['proveedorId', 'estado', 'desde', 'hasta']), pagination: { offset: (pagina - 1) * POR_PAGINA, limit: POR_PAGINA } },
    fetchPolicy: 'cache-and-network',
  })
  const [anular, { loading: anulandoCompra }] = useMutation(ANULAR, { refetchQueries: ['AlertasStock'] })
  const datos = data ?? previousData

  async function confirmarAnulacion(motivo) {
    try {
      await anular({ variables: { id: elegida.id, motivo } })
      toast.success(`Compra ${elegida.codigo} anulada`, { description: 'Se descontó del stock lo que había sumado.' })
      setElegida(null)
      refetch()
      return true
    } catch (error) {
      toast.error(mensajeError(error))
      return false
    }
  }

  const columnas = [
    { titulo: 'Compra', principal: true, celda: (c) => <span className="font-display font-bold">{c.codigo}</span> },
    { titulo: 'Proveedor', celda: (c) => c.proveedor.empresa },
    { titulo: 'Fecha', celda: (c) => <span className="text-texto-suave">{fechaHora(c.fecha)}</span> },
    { titulo: 'Unidades', className: 'text-right', celda: (c) => <span className="tabular-nums text-emerald-300">+{c.totalUnidades}</span> },
    { titulo: 'Total', className: 'text-right', celda: (c) => <span className="font-semibold tabular-nums">{formatoBs(c.total)}</span> },
    { titulo: 'Estado', celda: (c) => <Insignia estado={ESTADO_COMPRA[c.estado]} /> },
  ]

  return (
    <>
      <EncabezadoPanel titulo="Compras" texto="Mercadería comprada a proveedores: suma al stock del almacén elegido.">
        {tienePermiso('compras.add_notacompra') && <Boton onClick={() => setNueva(true)}><Plus className="size-4" /> Nueva compra</Boton>}
      </EncabezadoPanel>
      <div className="mb-5 flex flex-wrap gap-2">
        <Selector etiqueta="Proveedor" valor={filtros.proveedorId} alCambiar={(proveedorId) => cambiar({ proveedorId })} opciones={(datos?.proveedores ?? []).map((p) => [p.id, p.empresa])} />
        <Selector etiqueta="Estado" valor={filtros.estado} alCambiar={(estado) => cambiar({ estado })} opciones={ESTADO_COMPRA} />
        <RangoFechas desde={filtros.desde} hasta={filtros.hasta} alCambiar={cambiar} />
      </div>
      <Tabla columnas={columnas} filas={datos?.compras.results} cargando={loading} alAbrir={setElegida} total={datos?.compras.totalCount} pagina={pagina} alCambiarPagina={(p) => cambiar({ pagina: p })} />

      <PanelLateral abierto={nueva} alCerrar={() => setNueva(false)} titulo="Nueva compra" ancho="max-w-xl">
        {nueva && datos && <NuevaCompra proveedores={datos.proveedores} almacenes={datos.almacenes} alTerminar={() => { setNueva(false); refetch() }} />}
      </PanelLateral>
      <PanelLateral abierto={Boolean(elegida)} alCerrar={() => setElegida(null)} titulo={`Compra ${elegida?.codigo ?? ''}`} ancho="max-w-lg">
        {elegida && <DetalleCompra compra={elegida} alAnular={elegida.estado === 'REGISTRADO' && tienePermiso('compras.anular_compra') ? () => setAnulando(true) : null} />}
      </PanelLateral>
      <DialogoMotivo abierto={anulando} alCerrar={() => setAnulando(false)} titulo={`Anular ${elegida?.codigo ?? ''}`} texto="Se descuenta del stock lo que sumó esta compra. No se puede deshacer." boton="Anular compra" cargando={anulandoCompra} alConfirmar={confirmarAnulacion} />
    </>
  )
}
