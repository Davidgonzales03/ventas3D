import { useMutation, useQuery } from '@apollo/client/react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { useAuth } from '@/auth/contexto'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import { Buscador } from '@/components/panel/Filtros'
import FormularioCampos from '@/components/panel/FormularioCampos'
import Interruptor from '@/components/panel/Interruptor'
import PanelLateral from '@/components/panel/PanelLateral'
import Tabla from '@/components/panel/Tabla'
import Boton from '@/components/ui/Boton'
import Dialogo from '@/components/ui/Dialogo'
import { mensajeError } from '@/utilidades/errores'

// 'creado' / 'creada' según el género del registro (config.genero: 'o' | 'a')
const conGenero = (palabra, config) => `${palabra}${config.genero ?? 'o'}`
const sinTildes = (texto) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

function Editor({ config, fila, alTerminar }) {
  const [valores, setValores] = useState(() => (fila ? config.desdeFila(fila) : { ...config.iniciales }))
  const [errores, setErrores] = useState({})
  const [crear, { loading: creando }] = useMutation(config.crear)
  const [actualizar, { loading: actualizando }] = useMutation(config.actualizar)
  // `campos` puede depender del registro (p. ej. un dato que solo se elige al crear)
  const campos = typeof config.campos === 'function' ? config.campos(fila) : config.campos

  async function guardar(e) {
    e.preventDefault()
    const faltan = Object.fromEntries(
      campos.filter((c) => c.requerido && (valores[c.nombre] === '' || valores[c.nombre] === undefined || valores[c.nombre] === null)).map((c) => [c.nombre, 'Obligatorio']),
    )
    Object.assign(faltan, config.validar?.(valores) ?? {})
    setErrores(faltan)
    if (Object.keys(faltan).length) return
    try {
      if (fila) await actualizar({ variables: config.aVariables(valores, fila) })
      else await crear({ variables: config.aVariables(valores, null) })
      toast.success(`${config.nombre} ${conGenero(fila ? 'actualizad' : 'cread', config)}`, { description: valores.nombre })
      alTerminar()
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  return (
    <form id="form-maestro" onSubmit={guardar}>
      <FormularioCampos
        campos={campos}
        valores={valores}
        errores={errores}
        alCambiar={(nombre, valor) => { setValores((v) => ({ ...v, [nombre]: valor })); setErrores((er) => ({ ...er, [nombre]: undefined })) }}
        archivosActuales={fila ? config.archivosDeFila?.(fila) : undefined}
      />
      <Boton type="submit" cargando={creando || actualizando} className="mt-6 w-full">{fila ? 'Guardar cambios' : `Crear ${config.nombre.toLowerCase()}`}</Boton>
    </form>
  )
}

/**
 * Página CRUD para tablas maestras pequeñas (categorías, marcas, unidades, almacenes, proveedores…):
 * listado con búsqueda, interruptor de activo, alta/edición en panel lateral y eliminación.
 * Si un registro ya se usa, el backend no deja eliminarlo y sugiere desactivarlo.
 */
export default function Maestro({ config }) {
  const { tienePermiso } = useAuth()
  const [busqueda, setBusqueda] = useState('')
  const [editando, setEditando] = useState(null) // null | 'nuevo' | fila
  const [eliminando, setEliminando] = useState(null)
  const { data, loading, refetch } = useQuery(config.consulta, { variables: config.variables, fetchPolicy: 'cache-and-network' })
  const [actualizar] = useMutation(config.actualizar)
  const [eliminar, { loading: eliminandoRegistro }] = useMutation(config.eliminar)

  const puedeCrear = tienePermiso(config.permisos.crear)
  const puedeEditar = tienePermiso(config.permisos.editar)
  const puedeEliminar = config.eliminar && tienePermiso(config.permisos.eliminar)
  const filas = data && config.extraer(data).filter((f) => !busqueda || sinTildes(config.textoBusqueda(f)).includes(sinTildes(busqueda)))

  async function cambiarActivo(fila, activo) {
    try {
      await actualizar({ variables: config.aVariables({ activo }, fila, true) })
      toast.success(`${fila.nombre}: ${activo ? 'activo' : 'inactivo'}`)
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  async function confirmarEliminacion() {
    try {
      await eliminar({ variables: { id: eliminando.id } })
      toast.success(`${config.nombre} ${conGenero('eliminad', config)}`, { description: eliminando.nombre })
      setEliminando(null)
      refetch()
    } catch (error) {
      toast.error(mensajeError(error))
      setEliminando(null)
    }
  }

  const columnas = [
    ...config.columnas,
    ...(config.conActivo === false ? [] : [{
      titulo: 'Activo',
      celda: (f) => <Interruptor chico activo={f.activo} deshabilitado={!puedeEditar} alCambiar={(v) => cambiarActivo(f, v)} etiqueta={`Activar ${f.nombre}`} />,
    }]),
    ...(puedeEditar || puedeEliminar ? [{
      titulo: 'Acciones',
      className: 'text-right',
      celda: (f) => (
        <span className="flex justify-end gap-1">
          {puedeEditar && <button onClick={(e) => { e.stopPropagation(); setEditando(f) }} aria-label={`Editar ${f.nombre}`} className="grid size-8 cursor-pointer place-items-center text-texto-suave transition-colors hover:bg-white/10 hover:text-white"><Pencil className="size-4" /></button>}
          {puedeEliminar && <button onClick={(e) => { e.stopPropagation(); setEliminando(f) }} aria-label={`Eliminar ${f.nombre}`} className="grid size-8 cursor-pointer place-items-center text-texto-suave transition-colors hover:bg-rojo-500/15 hover:text-rojo-300"><Trash2 className="size-4" /></button>}
        </span>
      ),
    }] : []),
  ]

  return (
    <>
      <EncabezadoPanel titulo={config.titulo} texto={config.texto}>
        {puedeCrear && <Boton onClick={() => setEditando('nuevo')}><Plus className="size-4" /> {config.nuevo}</Boton>}
      </EncabezadoPanel>
      <Buscador valor={busqueda} alCambiar={setBusqueda} placeholder={`Buscar ${config.titulo.toLowerCase()}…`} className="mb-5 w-full sm:w-80" />
      <Tabla columnas={columnas} filas={filas} cargando={loading} alAbrir={puedeEditar ? setEditando : undefined} vacio={busqueda ? 'Nada coincide con la búsqueda.' : config.vacio} />

      <PanelLateral abierto={Boolean(editando)} alCerrar={() => setEditando(null)} titulo={editando === 'nuevo' ? config.nuevo : `Editar ${config.nombre.toLowerCase()}`} subtitulo={editando !== 'nuevo' ? editando?.nombre : undefined} ancho="max-w-lg">
        {editando && <Editor key={editando === 'nuevo' ? 'nuevo' : editando.id} config={config} fila={editando === 'nuevo' ? null : editando} alTerminar={() => { setEditando(null); refetch() }} />}
      </PanelLateral>

      <Dialogo
        abierto={Boolean(eliminando)}
        alCerrar={() => setEliminando(null)}
        titulo={`¿Eliminar ${eliminando?.nombre}?`}
        acciones={(
          <>
            <Boton variante="fantasma" onClick={() => setEliminando(null)}>Volver</Boton>
            <Boton cargando={eliminandoRegistro} onClick={confirmarEliminacion}><Trash2 className="size-4" /> Eliminar</Boton>
          </>
        )}
      >
        No se puede deshacer. Si ya se usa en otros registros no se eliminará: en ese caso desactívalo.
      </Dialogo>
    </>
  )
}
