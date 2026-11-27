import { useMutation, useQuery } from '@apollo/client/react'
import { Ban, Plus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { useAuth } from '@/auth/contexto'
import DialogoMotivo from '@/components/panel/DialogoMotivo'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import { Buscador, RangoFechas, Selector } from '@/components/panel/Filtros'
import LineasProductos from '@/components/panel/LineasProductos'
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

const ESTADO_MOVIMIENTO = {
  REGISTRADO: { texto: 'Registrado', color: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300' },
  ANULADO: { texto: 'Anulado', color: 'border-white/15 bg-white/5 text-texto-suave' },
}

function Nuevo({ config, almacenes, alTerminar }) {
  const [motivo, setMotivo] = useState('')
  const [observacion, setObservacion] = useState('')
  const [lineas, setLineas] = useState(() => [lineaNueva(almacenes[0]?.id)])
  const [error, setError] = useState('')
  const [crear, { loading }] = useMutation(config.crear, { refetchQueries: ['AlertasStock'] })

  async function guardar(e) {
    e.preventDefault()
    const problema = !motivo.trim() ? 'Indica el motivo.' : validarLineas(lineas)
    setError(problema ?? '')
    if (problema) return
    try {
      await crear({ variables: { datos: { motivo: motivo.trim(), observacion: observacion.trim(), detalles: lineasParaBackend(lineas) } } })
      toast.success(`${config.singular} registrado`, { description: `${lineas.reduce((t, l) => t + Number(l.cantidad), 0)} unidades ${config.efecto}.` })
      alTerminar()
    } catch (err) {
      setError(mensajeError(err))
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <AvisoError mensaje={error} />
      <Campo etiqueta="Motivo *" value={motivo} onChange={(e) => setMotivo(e.target.value)} list={`motivos-${config.clave}`} />
      <datalist id={`motivos-${config.clave}`}>{config.motivos.map((m) => <option key={m} value={m} />)}</datalist>
      <Campo etiqueta="Observación" value={observacion} onChange={(e) => setObservacion(e.target.value)} />
      <LineasProductos lineas={lineas} alCambiar={setLineas} almacenes={almacenes} />
      <Boton type="submit" cargando={loading} className="w-full">Registrar {config.singular.toLowerCase()}</Boton>
    </form>
  )
}

function Detalle({ movimiento, config, alAnular }) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-display text-xl font-black">{movimiento.motivo}</p>
          <p className="text-sm text-texto-tenue">{fechaHora(movimiento.fecha)} · {movimiento.usuario.nombreCompleto}</p>
        </div>
        <Insignia estado={ESTADO_MOVIMIENTO[movimiento.estado]} className="text-xs" />
      </div>
      {movimiento.observacion && <p className="border-l-2 border-white/15 pl-3 text-sm text-texto-suave">{movimiento.observacion}</p>}
      {movimiento.estado === 'ANULADO' && (
        <p className="bg-white/5 p-3 text-sm text-texto-suave">Anulado {fechaHora(movimiento.fechaAnulacion)} por {movimiento.anuladoPor?.nombreCompleto}: {movimiento.motivoAnulacion}</p>
      )}
      <ul className="divide-y divide-white/5 border-y border-white/5">
        {movimiento.detalles.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-3 py-3 text-sm">
            <span className="min-w-0"><b className="block truncate">{d.control.producto.nombre}</b><span className="text-xs text-texto-tenue">{d.control.producto.codigo} · {d.control.almacen.nombre}</span></span>
            <span className={`font-display text-lg font-black ${config.signo === '+' ? 'text-emerald-300' : 'text-rojo-300'}`}>{config.signo}{d.cantidad}</span>
          </li>
        ))}
      </ul>
      {alAnular && <Boton variante="contorno" onClick={alAnular} className="w-full"><Ban className="size-4" /> Anular {config.singular.toLowerCase()}</Boton>}
    </div>
  )
}

/**
 * Ingresos o egresos de inventario (ajustes, devoluciones, mermas…). Las compras y ventas mueven el stock por su cuenta.
 * `config`: { clave, titulo, singular, texto, efecto, signo, motivos, consulta, extraer, crear, anular, permisos }
 */
export default function Movimientos({ config }) {
  const { tienePermiso } = useAuth()
  const [filtros, cambiar, pagina] = useFiltrosURL()
  const [nuevo, setNuevo] = useState(false)
  const [elegido, setElegido] = useState(null)
  const [anulando, setAnulando] = useState(false)
  const { data, previousData, loading, refetch } = useQuery(config.consulta, {
    variables: { filtro: filtroParaBackend(filtros, ['busqueda', 'estado', 'almacenId', 'desde', 'hasta']), pagination: { offset: (pagina - 1) * POR_PAGINA, limit: POR_PAGINA } },
    fetchPolicy: 'cache-and-network',
  })
  const [anular, { loading: anulandoMovimiento }] = useMutation(config.anular, { refetchQueries: ['AlertasStock'] })
  const datos = data ?? previousData
  const lista = datos && config.extraer(datos)

  async function confirmarAnulacion(motivo) {
    try {
      await anular({ variables: { id: elegido.id, motivo } })
      toast.success(`${config.singular} anulado`, { description: 'El stock volvió a como estaba.' })
      setElegido(null)
      refetch()
      return true
    } catch (error) {
      toast.error(mensajeError(error))
      return false
    }
  }

  const columnas = [
    { titulo: 'Fecha', principal: true, celda: (m) => <b>{fechaHora(m.fecha)}</b> },
    { titulo: 'Motivo', celda: (m) => m.motivo },
    { titulo: 'Productos', className: 'max-w-72', celda: (m) => <span className="line-clamp-1 text-texto-suave">{m.detalles.map((d) => d.control.producto.nombre).join(', ')}</span> },
    { titulo: 'Unidades', className: 'text-right', celda: (m) => <span className={`font-semibold tabular-nums ${config.signo === '+' ? 'text-emerald-300' : 'text-rojo-300'}`}>{config.signo}{m.totalUnidades}</span> },
    { titulo: 'Registró', celda: (m) => <span className="text-texto-suave">{m.usuario.nombreCompleto}</span> },
    { titulo: 'Estado', celda: (m) => <Insignia estado={ESTADO_MOVIMIENTO[m.estado]} /> },
  ]

  return (
    <>
      <EncabezadoPanel titulo={config.titulo} texto={config.texto}>
        {tienePermiso(config.permisos.crear) && <Boton onClick={() => setNuevo(true)}><Plus className="size-4" /> Nuevo {config.singular.toLowerCase()}</Boton>}
      </EncabezadoPanel>
      <div className="mb-5 flex flex-wrap gap-2">
        <Buscador valor={filtros.busqueda} alCambiar={(busqueda) => cambiar({ busqueda })} placeholder="Motivo o producto…" className="w-full sm:w-72" />
        <Selector etiqueta="Almacén" valor={filtros.almacenId} alCambiar={(almacenId) => cambiar({ almacenId })} opciones={(datos?.almacenes ?? []).map((a) => [a.id, a.nombre])} />
        <Selector etiqueta="Estado" valor={filtros.estado} alCambiar={(estado) => cambiar({ estado })} opciones={ESTADO_MOVIMIENTO} />
        <RangoFechas desde={filtros.desde} hasta={filtros.hasta} alCambiar={cambiar} />
      </div>
      <Tabla
        columnas={columnas}
        filas={lista?.results}
        cargando={loading}
        alAbrir={setElegido}
        total={lista?.totalCount}
        pagina={pagina}
        alCambiarPagina={(p) => cambiar({ pagina: p })}
      />

      <PanelLateral abierto={nuevo} alCerrar={() => setNuevo(false)} titulo={`Nuevo ${config.singular.toLowerCase()}`} subtitulo={config.texto} ancho="max-w-lg">
        {nuevo && datos && <Nuevo config={config} almacenes={datos.almacenes} alTerminar={() => { setNuevo(false); refetch() }} />}
      </PanelLateral>
      <PanelLateral abierto={Boolean(elegido)} alCerrar={() => setElegido(null)} titulo={config.singular} ancho="max-w-lg">
        {elegido && (
          <Detalle
            movimiento={elegido}
            config={config}
            alAnular={elegido.estado === 'REGISTRADO' && tienePermiso(config.permisos.anular) ? () => setAnulando(true) : null}
          />
        )}
      </PanelLateral>
      <DialogoMotivo
        abierto={anulando}
        alCerrar={() => setAnulando(false)}
        titulo={`Anular ${config.singular.toLowerCase()}`}
        texto={`Se revierte el stock (${config.signo === '+' ? 'se restan' : 'se devuelven'} las unidades). No se puede deshacer.`}
        boton="Anular"
        cargando={anulandoMovimiento}
        alConfirmar={confirmarAnulacion}
      />
    </>
  )
}
