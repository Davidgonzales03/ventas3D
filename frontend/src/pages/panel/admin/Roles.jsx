import { gql } from '@apollo/client'
import { useMutation, useQuery } from '@apollo/client/react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Lock, Plus, Save, Trash2, Users } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { useAuth } from '@/auth/contexto'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import Boton from '@/components/ui/Boton'
import Campo from '@/components/ui/Campo'
import Dialogo from '@/components/ui/Dialogo'
import { mensajeError } from '@/utilidades/errores'

const ROLES = gql`
  query RolesPanel {
    roles { id nombre descripcion esProtegido cantidadUsuarios permisos { id } }
    permisosPorModulo { modulo permisos { id clave nombre } }
  }
`
const CREAR = gql`mutation CrearRol($datos: CrearRolInput!) { crearRol(datos: $datos) { id } }`
const ACTUALIZAR = gql`mutation ActualizarRol($id: ID!, $datos: ActualizarRolInput!) { actualizarRol(id: $id, datos: $datos) { id nombre descripcion permisos { id } } }`
const ELIMINAR = gql`mutation EliminarRol($id: ID!) { eliminarRol(id: $id) }`

function Casilla({ marcada, parcial = false }) {
  return (
    <span className={`grid size-5 shrink-0 place-items-center border transition-colors ${marcada || parcial ? 'border-rojo-500 bg-rojo-500' : 'border-white/30'}`}>
      <AnimatePresence>
        {marcada && <motion.span initial={{ scale: 0, rotate: -45 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }}><Check className="size-3.5" /></motion.span>}
        {!marcada && parcial && <motion.span initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} className="h-0.5 w-2.5 bg-white" />}
      </AnimatePresence>
    </span>
  )
}

function Modulo({ modulo, elegidos, alCambiar, soloLectura, abierto, alAbrir }) {
  const ids = modulo.permisos.map((p) => p.id)
  const cuantos = ids.filter((id) => elegidos.has(id)).length
  const todos = cuantos === ids.length

  function alternarTodos() {
    const nuevos = new Set(elegidos)
    ids.forEach((id) => (todos ? nuevos.delete(id) : nuevos.add(id)))
    alCambiar(nuevos)
  }

  function alternar(id) {
    const nuevos = new Set(elegidos)
    if (nuevos.has(id)) nuevos.delete(id)
    else nuevos.add(id)
    alCambiar(nuevos)
  }

  return (
    <div className="border border-white/10 bg-negro-900">
      <div className="flex items-center gap-3 px-4 py-3">
        <button type="button" disabled={soloLectura} onClick={alternarTodos} aria-label={`Todos los permisos de ${modulo.modulo}`} className="cursor-pointer disabled:cursor-default">
          <Casilla marcada={todos} parcial={cuantos > 0} />
        </button>
        <button type="button" onClick={alAbrir} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left">
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{modulo.modulo}</span>
            <span className="mt-1 block h-1 overflow-hidden rounded-full bg-white/5">
              <motion.span animate={{ width: `${(cuantos / ids.length) * 100}%` }} className="block h-full rounded-full bg-rojo-500" />
            </span>
          </span>
          <span className="text-xs tabular-nums text-texto-tenue">{cuantos}/{ids.length}</span>
          <motion.span animate={{ rotate: abierto ? 180 : 0 }}><ChevronDown className="size-4 text-texto-tenue" /></motion.span>
        </button>
      </div>
      <AnimatePresence initial={false}>
        {abierto && (
          <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="grid overflow-hidden border-t border-white/5 sm:grid-cols-2">
            {modulo.permisos.map((p) => (
              <li key={p.id}>
                <button type="button" disabled={soloLectura} onClick={() => alternar(p.id)} title={p.clave} className="flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors hover:bg-white/[0.03] disabled:cursor-default">
                  <Casilla marcada={elegidos.has(p.id)} />
                  <span className={elegidos.has(p.id) ? 'text-white' : 'text-texto-suave'}>{p.nombre}</span>
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}

function EditorRol({ rol, modulos, alTerminar }) {
  const { tienePermiso } = useAuth()
  const [nombre, setNombre] = useState(rol?.nombre ?? '')
  const [descripcion, setDescripcion] = useState(rol?.descripcion ?? '')
  const [elegidos, setElegidos] = useState(() => new Set(rol?.permisos.map((p) => p.id) ?? []))
  const [abierto, setAbierto] = useState(modulos[0]?.modulo)
  const [eliminando, setEliminando] = useState(false)
  const [crear, { loading: creando }] = useMutation(CREAR)
  const [actualizar, { loading: actualizando }] = useMutation(ACTUALIZAR)
  const [eliminar, { loading: eliminandoRol }] = useMutation(ELIMINAR)
  const soloLectura = rol?.esProtegido || !tienePermiso(rol ? 'auth.change_group' : 'auth.add_group')

  async function guardar() {
    if (!nombre.trim()) {
      toast.error('Escribe el nombre del rol')
      return
    }
    const datos = { nombre: nombre.trim(), descripcion: descripcion.trim(), permisosIds: [...elegidos] }
    try {
      if (rol) await actualizar({ variables: { id: rol.id, datos } })
      else await crear({ variables: { datos } })
      toast.success(rol ? 'Rol actualizado' : 'Rol creado', { description: `${elegidos.size} permisos · los usuarios con este rol ven los cambios al recargar.` })
      alTerminar(rol ? rol.id : null)
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  async function confirmarEliminacion() {
    try {
      await eliminar({ variables: { id: rol.id } })
      toast.success(`Rol ${rol.nombre} eliminado`)
      setEliminando(false)
      alTerminar(null)
    } catch (error) {
      toast.error(mensajeError(error))
      setEliminando(false)
    }
  }

  return (
    <motion.div key={rol?.id ?? 'nuevo'} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-5">
      {rol?.esProtegido && (
        <p className="flex items-center gap-2 border border-rojo-500/30 bg-rojo-500/10 p-3 text-sm text-rojo-200"><Lock className="size-4 shrink-0" /> El rol Administrador tiene acceso total y no se puede modificar.</p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Nombre del rol" value={nombre} onChange={(e) => setNombre(e.target.value)} disabled={soloLectura} />
        <Campo etiqueta="Descripción" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} disabled={soloLectura} />
      </div>
      <div className="flex items-center justify-between">
        <p className="font-display text-xs font-bold uppercase tracking-[0.2em] text-texto-suave">Permisos</p>
        <p className="text-sm"><b className="font-display text-lg">{rol?.esProtegido ? 'Todos' : elegidos.size}</b> <span className="text-texto-tenue">elegidos</span></p>
      </div>
      <div className="space-y-2">
        {modulos.map((m) => (
          <Modulo
            key={m.modulo}
            modulo={m}
            elegidos={rol?.esProtegido ? new Set(m.permisos.map((p) => p.id)) : elegidos}
            alCambiar={setElegidos}
            soloLectura={soloLectura}
            abierto={abierto === m.modulo}
            alAbrir={() => setAbierto((a) => (a === m.modulo ? null : m.modulo))}
          />
        ))}
      </div>
      {!soloLectura && (
        <div className="flex flex-wrap justify-end gap-2">
          {rol && tienePermiso('auth.delete_group') && <Boton variante="fantasma" onClick={() => setEliminando(true)}><Trash2 className="size-4" /> Eliminar rol</Boton>}
          <Boton cargando={creando || actualizando} onClick={guardar}><Save className="size-4" /> {rol ? 'Guardar cambios' : 'Crear rol'}</Boton>
        </div>
      )}
      <Dialogo
        abierto={eliminando}
        alCerrar={() => setEliminando(false)}
        titulo={`¿Eliminar el rol ${rol?.nombre}?`}
        acciones={(
          <>
            <Boton variante="fantasma" onClick={() => setEliminando(false)}>Volver</Boton>
            <Boton cargando={eliminandoRol} onClick={confirmarEliminacion}>Eliminar</Boton>
          </>
        )}
      >
        {rol?.cantidadUsuarios ? `${rol.cantidadUsuarios} usuario(s) tienen este rol y perderán sus permisos.` : 'Ningún usuario tiene este rol.'}
      </Dialogo>
    </motion.div>
  )
}

export default function Roles() {
  const { tienePermiso } = useAuth()
  const { data, loading, refetch } = useQuery(ROLES, { fetchPolicy: 'cache-and-network' })
  const [elegido, setElegido] = useState(null) // id del rol, 'nuevo' o null (el primero)

  if (loading && !data) return <div className="h-96 animate-pulse bg-negro-850" />
  const roles = data.roles
  const rolActual = elegido === 'nuevo' ? null : roles.find((r) => r.id === elegido) ?? roles[0]

  return (
    <>
      <EncabezadoPanel titulo="Roles y permisos" texto="Qué puede ver y hacer cada tipo de usuario del panel.">
        {tienePermiso('auth.add_group') && <Boton onClick={() => setElegido('nuevo')}><Plus className="size-4" /> Nuevo rol</Boton>}
      </EncabezadoPanel>
      <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
        <ul className="space-y-2">
          {roles.map((rol, i) => {
            const activo = elegido !== 'nuevo' && rolActual?.id === rol.id
            return (
              <motion.li key={rol.id} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}>
                <button onClick={() => setElegido(rol.id)} className={`relative w-full cursor-pointer border p-4 text-left transition-colors ${activo ? 'border-rojo-500/60' : 'border-white/5 bg-negro-850 hover:border-white/20'}`}>
                  {activo && <motion.span layoutId="rol-activo" className="absolute inset-0 -z-0 bg-gradient-to-r from-rojo-500/20 to-transparent" />}
                  <span className="relative flex items-center gap-2 font-display font-bold uppercase">{rol.esProtegido && <Lock className="size-4 text-rojo-400" />}{rol.nombre}</span>
                  <span className="relative mt-1 line-clamp-2 block text-xs text-texto-tenue">{rol.descripcion}</span>
                  <span className="relative mt-2 flex items-center gap-1 text-xs text-texto-suave"><Users className="size-3.5" /> {rol.cantidadUsuarios} usuario{rol.cantidadUsuarios === 1 ? '' : 's'} · {rol.esProtegido ? 'todos los' : rol.permisos.length} permisos</span>
                </button>
              </motion.li>
            )
          })}
          {elegido === 'nuevo' && (
            <motion.li initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="border border-dashed border-rojo-500/60 bg-rojo-500/5 p-4 font-display font-bold uppercase">Nuevo rol</motion.li>
          )}
        </ul>
        <section className="border border-white/5 bg-negro-850 p-5">
          <EditorRol
            key={elegido === 'nuevo' ? 'nuevo' : rolActual?.id}
            rol={rolActual}
            modulos={data.permisosPorModulo}
            alTerminar={(id) => { setElegido(id); refetch() }}
          />
        </section>
      </div>
    </>
  )
}
