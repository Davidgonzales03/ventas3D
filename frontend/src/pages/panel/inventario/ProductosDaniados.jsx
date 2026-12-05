import { gql } from '@apollo/client'
import { useMutation, useQuery } from '@apollo/client/react'
import { motion } from 'motion/react'
import { Hourglass, PackageCheck, ShieldAlert, Trash2, Wrench } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { useAuth } from '@/auth/contexto'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import { Pestanas } from '@/components/panel/Filtros'
import PanelLateral from '@/components/panel/PanelLateral'
import Tabla from '@/components/panel/Tabla'
import TarjetaMetrica from '@/components/panel/TarjetaMetrica'
import Boton from '@/components/ui/Boton'
import Dialogo from '@/components/ui/Dialogo'
import Insignia from '@/components/ui/Insignia'
import { POR_PAGINA, useFiltrosURL } from '@/panel/useFiltrosURL'
import { mensajeError } from '@/utilidades/errores'
import { ESTADO_PRODUCTO_DANIADO, fechaHora } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

const CAMPOS_DANIADO = `
  id estado cantidad costoUnitario valor proveedor ingresoId observacion fechaResolucion creadoEn
  producto { id codigo nombre }
  devolucion { id motivo fotoUrl codigoVenta ventaId fechaResolucion respuesta }
  gestionadoPor { id nombreCompleto }
`
const DANIADOS = gql`
  query ProductosDaniados($estado: EstadoProductoDaniado, $pagination: OffsetPaginationInput) {
    productosDaniados(estado: $estado, pagination: $pagination) { totalCount results { ${CAMPOS_DANIADO} } }
    resumenProductosDaniados { pendientes enGarantia reparados desechados valorEnEspera valorPerdido }
  }
`
const OPCIONES = gql`
  query OpcionesProductoDaniado {
    proveedores { id empresa }
    almacenes { id nombre esTienda }
  }
`
const GARANTIA = gql`
  mutation EnviarProductoDaniadoAGarantia($id: ID!, $proveedorId: ID!, $observacion: String!) {
    enviarProductoDaniadoAGarantia(id: $id, proveedorId: $proveedorId, observacion: $observacion) { ${CAMPOS_DANIADO} }
  }
`
const REPARADO = gql`
  mutation MarcarProductoDaniadoReparado($id: ID!, $almacenId: ID!, $observacion: String!) {
    marcarProductoDaniadoReparado(id: $id, almacenId: $almacenId, observacion: $observacion) { ${CAMPOS_DANIADO} }
  }
`
const DESECHAR = gql`
  mutation DesecharProductoDaniado($id: ID!, $motivo: String!) { desecharProductoDaniado(id: $id, motivo: $motivo) { ${CAMPOS_DANIADO} } }
`

const PESTANAS = [
  { valor: 'PENDIENTE', texto: 'Pendientes' },
  { valor: 'EN_GARANTIA', texto: 'En garantía' },
  { valor: 'REPARADO', texto: 'Reparados' },
  { valor: 'DESECHADO', texto: 'Desechados' },
  { valor: 'TODOS', texto: 'Todos' },
]

// Qué se puede hacer desde cada estado (igual que en el backend)
const ACCIONES_POR_ESTADO = { PENDIENTE: ['garantia', 'reparado', 'desechar'], EN_GARANTIA: ['reparado', 'desechar'] }

const ACCIONES = {
  garantia: { titulo: 'Reclamar al proveedor', boton: 'Enviar a garantía', icono: ShieldAlert, selector: 'proveedor', nota: 'Observación (opcional)' },
  reparado: { titulo: 'Marcar como reparado', boton: 'Volver al stock', icono: Wrench, selector: 'almacen', nota: 'Observación (opcional)' },
  desechar: { titulo: 'Desechar producto', boton: 'Desechar', icono: Trash2, nota: 'Motivo (queda como respaldo de la pérdida)' },
}

/** Diálogo de cada destino: elige proveedor o almacén cuando hace falta y anota una observación. */
function DialogoDestino({ accion, producto, alCerrar, alTerminar }) {
  const config = ACCIONES[accion]
  const { data } = useQuery(OPCIONES, { skip: !config.selector })
  const [mutar, { loading }] = useMutation({ garantia: GARANTIA, reparado: REPARADO, desechar: DESECHAR }[accion])
  const opciones = config.selector === 'proveedor'
    ? (data?.proveedores ?? []).map((p) => [p.id, p.empresa])
    : (data?.almacenes ?? []).map((a) => [a.id, a.esTienda ? `${a.nombre} (tienda)` : a.nombre])
  const [eleccion, setEleccion] = useState('')
  const [nota, setNota] = useState('')
  const listo = (!config.selector || eleccion) && (accion !== 'desechar' || nota.trim())

  async function confirmar() {
    const variables = {
      id: producto.id,
      ...(accion === 'garantia' && { proveedorId: eleccion, observacion: nota.trim() }),
      ...(accion === 'reparado' && { almacenId: eleccion, observacion: nota.trim() }),
      ...(accion === 'desechar' && { motivo: nota.trim() }),
    }
    try {
      await mutar({ variables })
      toast.success({ garantia: 'Enviado a garantía', reparado: `${producto.cantidad} u. volvieron al stock`, desechar: 'Producto desechado' }[accion])
      alTerminar()
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo={config.titulo}
      acciones={(
        <>
          <Boton variante="fantasma" onClick={alCerrar}>Volver</Boton>
          <Boton cargando={loading} disabled={!listo} onClick={confirmar}>{config.boton}</Boton>
        </>
      )}
    >
      <div className="space-y-4 text-sm">
        <p>{producto.cantidad} × {producto.producto.nombre}{accion === 'reparado' && ': se suman al stock vendible del almacén elegido, con un ingreso registrado.'}</p>
        {config.selector && (
          <label className="block">
            <span className="text-xs uppercase tracking-widest text-texto-tenue">{config.selector === 'proveedor' ? 'Proveedor' : 'Almacén'}</span>
            <select value={eleccion} onChange={(e) => setEleccion(e.target.value)} className="mt-1 w-full border border-white/10 bg-negro-950 p-3 text-white outline-none focus:border-rojo-500">
              <option value="">Elegir…</option>
              {opciones.map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
            </select>
          </label>
        )}
        <label className="block">
          <span className="text-xs uppercase tracking-widest text-texto-tenue">{config.nota}</span>
          <textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} maxLength={255} className="mt-1 w-full border border-white/10 bg-negro-950 p-3 text-white outline-none focus:border-rojo-500" />
        </label>
      </div>
    </Dialogo>
  )
}

function Detalle({ producto, alTerminar }) {
  const { tienePermiso } = useAuth()
  const [accion, setAccion] = useState(null)
  const posibles = tienePermiso('ventas.change_productodaniado') ? (ACCIONES_POR_ESTADO[producto.estado] ?? []) : []
  const d = producto.devolucion

  return (
    <>
      <div className="space-y-5 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-display text-2xl font-black">{producto.cantidad} × {producto.producto.nombre}</p>
            <p className="text-texto-suave">{producto.producto.codigo} · costo {producto.costoUnitario ? formatoBs(producto.valor) : 'sin precio de compra'}</p>
          </div>
          <Insignia estado={ESTADO_PRODUCTO_DANIADO[producto.estado]} />
        </div>
        <dl className="grid grid-cols-2 gap-3 border-y border-white/5 py-4">
          <div><dt className="text-xs text-texto-tenue">Pedido</dt><dd><Link to={`/panel/pedidos/${d.ventaId}`} className="font-semibold text-rojo-300 hover:underline">{d.codigoVenta}</Link></dd></div>
          <div><dt className="text-xs text-texto-tenue">Llegó a la tienda</dt><dd>{fechaHora(d.fechaResolucion ?? producto.creadoEn)}</dd></div>
          <div className="col-span-2"><dt className="text-xs text-texto-tenue">Daño según el cliente</dt><dd>{d.motivo}</dd></div>
          {d.respuesta && <div className="col-span-2"><dt className="text-xs text-texto-tenue">Estado en que llegó</dt><dd>{d.respuesta}</dd></div>}
          {producto.proveedor && <div><dt className="text-xs text-texto-tenue">Garantía con</dt><dd>{producto.proveedor}</dd></div>}
          {producto.observacion && <div className="col-span-2"><dt className="text-xs text-texto-tenue">Observación</dt><dd>{producto.observacion}</dd></div>}
          {producto.ingresoId && <div><dt className="text-xs text-texto-tenue">Volvió al stock</dt><dd><Link to="/panel/ingresos" className="text-rojo-300 hover:underline">Ingreso #{producto.ingresoId}</Link></dd></div>}
          {producto.gestionadoPor && <div><dt className="text-xs text-texto-tenue">Último cambio por</dt><dd>{producto.gestionadoPor.nombreCompleto}</dd></div>}
        </dl>
        <motion.img initial={{ opacity: 0 }} animate={{ opacity: 1 }} src={d.fotoUrl} alt="Foto del daño enviada por el cliente" className="max-h-72 w-full border border-white/10 bg-negro-950 object-contain" />
        {posibles.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {posibles.map((clave) => {
              const { boton, icono: Icono } = ACCIONES[clave]
              return <Boton key={clave} variante={clave === 'desechar' ? 'fantasma' : 'contorno'} className="flex-1" onClick={() => setAccion(clave)}><Icono className="size-4" /> {boton}</Boton>
            })}
          </div>
        )}
      </div>
      {accion && <DialogoDestino accion={accion} producto={producto} alCerrar={() => setAccion(null)} alTerminar={() => { setAccion(null); alTerminar() }} />}
    </>
  )
}

export default function ProductosDaniados() {
  const [filtros, cambiar, pagina] = useFiltrosURL({ estado: 'PENDIENTE' })
  const [elegido, setElegido] = useState(null)
  const { data, previousData, loading, refetch } = useQuery(DANIADOS, {
    variables: {
      ...(filtros.estado !== 'TODOS' && { estado: filtros.estado }),
      pagination: { offset: (pagina - 1) * POR_PAGINA, limit: POR_PAGINA },
    },
    fetchPolicy: 'cache-and-network',
  })
  const datos = data ?? previousData
  const r = datos?.resumenProductosDaniados
  const contadores = { PENDIENTE: r?.pendientes, EN_GARANTIA: r?.enGarantia }
  const pestanas = PESTANAS.map((p) => ({ ...p, contador: contadores[p.valor] }))

  const columnas = [
    { titulo: 'Producto', principal: true, celda: (p) => <span className="font-semibold">{p.cantidad} × {p.producto.nombre}</span> },
    { titulo: 'Pedido', celda: (p) => <span className="font-display font-bold">{p.devolucion.codigoVenta}</span> },
    { titulo: 'Costo', className: 'text-right', celda: (p) => <span className="tabular-nums">{p.costoUnitario ? formatoBs(p.valor) : '—'}</span> },
    { titulo: 'Llegó', celda: (p) => <span className="text-texto-suave">{fechaHora(p.devolucion.fechaResolucion ?? p.creadoEn)}</span> },
    { titulo: 'Estado', celda: (p) => <Insignia estado={ESTADO_PRODUCTO_DANIADO[p.estado]} /> },
  ]

  return (
    <>
      <EncabezadoPanel
        titulo="Productos dañados"
        texto="Lo que volvió por devoluciones reembolsadas. No suma al stock: se reclama al proveedor, se repara (y vuelve al stock) o se desecha."
      />
      {r && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <TarjetaMetrica indice={0} titulo="Por decidir" icono={Hourglass} valor={r.pendientes} pie="esperan un destino" />
          <TarjetaMetrica indice={1} titulo="En garantía" icono={ShieldAlert} valor={r.enGarantia} pie={`${formatoBs(r.valorEnEspera)} en espera`} />
          <TarjetaMetrica indice={2} titulo="Reparados" icono={PackageCheck} valor={r.reparados} pie="volvieron al stock" />
          <TarjetaMetrica indice={3} titulo="Pérdida por daños" icono={Trash2} valor={r.valorPerdido} formato={formatoBs} pie={`${r.desechados} desechados, a precio de compra`} />
        </div>
      )}
      <Pestanas id="productos-daniados" opciones={pestanas} valor={filtros.estado} alCambiar={(estado) => cambiar({ estado })} />
      <Tabla
        columnas={columnas}
        filas={datos?.productosDaniados.results}
        cargando={loading}
        alAbrir={setElegido}
        vacio={filtros.estado === 'PENDIENTE' ? 'No hay productos dañados esperando destino.' : undefined}
        total={datos?.productosDaniados.totalCount}
        pagina={pagina}
        alCambiarPagina={(p) => cambiar({ pagina: p })}
      />
      <PanelLateral abierto={Boolean(elegido)} alCerrar={() => setElegido(null)} titulo="Producto dañado" subtitulo={elegido?.devolucion.codigoVenta}>
        {elegido && <Detalle producto={elegido} alTerminar={() => { setElegido(null); refetch() }} />}
      </PanelLateral>
    </>
  )
}
