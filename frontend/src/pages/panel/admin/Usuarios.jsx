import { gql } from '@apollo/client'
import { useMutation, useQuery } from '@apollo/client/react'
import { motion } from 'motion/react'
import { Check, Plus, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { useAuth } from '@/auth/contexto'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import { Buscador, Selector } from '@/components/panel/Filtros'
import Interruptor from '@/components/panel/Interruptor'
import PanelLateral from '@/components/panel/PanelLateral'
import Tabla from '@/components/panel/Tabla'
import Boton from '@/components/ui/Boton'
import Campo from '@/components/ui/Campo'
import { useConEspera } from '@/hooks/useConEspera'
import AvisoError from '@/pages/acceso/AvisoError'
import { mensajeError } from '@/utilidades/errores'
import { fechaHora } from '@/utilidades/estados'

const USUARIOS = gql`
  query UsuariosPanel($busqueda: String, $activo: Boolean) {
    usuarios(busqueda: $busqueda, activo: $activo) { id username correo nombreCompleto activo esAdministrador fechaRegistro ultimoAcceso roles { id nombre } }
    roles { id nombre descripcion esProtegido }
  }
`
const CREAR = gql`mutation CrearUsuario($datos: CrearUsuarioInput!) { crearUsuario(datos: $datos) { id } }`
const ACTUALIZAR = gql`mutation ActualizarUsuario($id: ID!, $datos: ActualizarUsuarioInput!) { actualizarUsuario(id: $id, datos: $datos) { id username correo nombreCompleto } }`
const ROLES = gql`mutation AsignarRolesUsuario($id: ID!, $rolesIds: [ID!]!) { asignarRolesUsuario(id: $id, rolesIds: $rolesIds) { id esAdministrador roles { id nombre } } }`
const ESTADO = gql`mutation CambiarEstadoUsuario($id: ID!, $activo: Boolean!) { cambiarEstadoUsuario(id: $id, activo: $activo) { id activo } }`

function ElegirRoles({ roles, elegidos, alCambiar }) {
  return (
    <div className="space-y-2">
      <p className="text-xs uppercase tracking-widest text-texto-tenue">Roles</p>
      {roles.map((rol) => {
        const activo = elegidos.includes(rol.id)
        return (
          <motion.button
            key={rol.id}
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={() => alCambiar(activo ? elegidos.filter((id) => id !== rol.id) : [...elegidos, rol.id])}
            aria-pressed={activo}
            className={`flex w-full cursor-pointer items-start gap-3 border p-3 text-left transition-colors ${activo ? 'border-rojo-500/60 bg-rojo-500/10' : 'border-white/10 hover:border-white/25'}`}
          >
            <span className={`mt-0.5 grid size-5 shrink-0 place-items-center border transition-colors ${activo ? 'border-rojo-500 bg-rojo-500' : 'border-white/30'}`}>
              {activo && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}><Check className="size-3.5" /></motion.span>}
            </span>
            <span>
              <span className="flex items-center gap-1.5 text-sm font-semibold">{rol.esProtegido && <ShieldCheck className="size-4 text-rojo-400" />}{rol.nombre}</span>
              <span className="block text-xs text-texto-tenue">{rol.descripcion}</span>
            </span>
          </motion.button>
        )
      })}
    </div>
  )
}

function Editor({ usuario, roles, alTerminar }) {
  const [datos, setDatos] = useState({ nombreCompleto: usuario?.nombreCompleto ?? '', username: usuario?.username ?? '', correo: usuario?.correo ?? '', password: '' })
  const [rolesIds, setRolesIds] = useState(() => usuario?.roles.map((r) => r.id) ?? [])
  const [error, setError] = useState('')
  const [crear, { loading: creando }] = useMutation(CREAR)
  const [actualizar, { loading: actualizando }] = useMutation(ACTUALIZAR)
  const [asignar, { loading: asignando }] = useMutation(ROLES)
  const cambiar = (campo) => (e) => setDatos((d) => ({ ...d, [campo]: e.target.value }))

  async function guardar(e) {
    e.preventDefault()
    if (!datos.nombreCompleto.trim() || !datos.username.trim() || !datos.correo.trim() || (!usuario && !datos.password)) {
      setError('Completa nombre, usuario, correo' + (usuario ? '.' : ' y contraseña.'))
      return
    }
    setError('')
    try {
      if (usuario) {
        const { password, ...resto } = datos
        await actualizar({ variables: { id: usuario.id, datos: { ...resto, ...(password && { password }) } } })
        const antes = usuario.roles.map((r) => r.id).sort().join()
        if (antes !== [...rolesIds].sort().join()) await asignar({ variables: { id: usuario.id, rolesIds } })
        toast.success('Usuario actualizado', { description: datos.nombreCompleto })
      } else {
        await crear({ variables: { datos: { ...datos, rolesIds } } })
        toast.success('Usuario creado', { description: `Ya puede ingresar como ${datos.username}.` })
      }
      alTerminar()
    } catch (err) {
      setError(mensajeError(err))
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <AvisoError mensaje={error} />
      <Campo etiqueta="Nombre completo *" value={datos.nombreCompleto} onChange={cambiar('nombreCompleto')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Usuario *" value={datos.username} onChange={cambiar('username')} autoComplete="off" />
        <Campo etiqueta="Correo *" tipo="email" value={datos.correo} onChange={cambiar('correo')} autoComplete="off" />
      </div>
      <Campo etiqueta={usuario ? 'Nueva contraseña (opcional)' : 'Contraseña *'} tipo="password" value={datos.password} onChange={cambiar('password')} autoComplete="new-password" ayuda="Mínimo 8 caracteres, distinta del usuario." />
      <ElegirRoles roles={roles} elegidos={rolesIds} alCambiar={setRolesIds} />
      <Boton type="submit" cargando={creando || actualizando || asignando} className="w-full">{usuario ? 'Guardar cambios' : 'Crear usuario'}</Boton>
    </form>
  )
}

export default function Usuarios() {
  const { usuario: actual, tienePermiso } = useAuth()
  const [busqueda, setBusqueda] = useState('')
  const [activo, setActivo] = useState('')
  const [editando, setEditando] = useState(null)
  const busquedaEnEspera = useConEspera(busqueda, 300)
  const { data, previousData, loading, refetch } = useQuery(USUARIOS, {
    variables: { busqueda: busquedaEnEspera || null, activo: activo === '' ? null : activo === 'true' },
    fetchPolicy: 'cache-and-network',
  })
  const [cambiarEstado] = useMutation(ESTADO)
  const datos = data ?? previousData
  const puedeEditar = tienePermiso('usuarios.change_usuario')

  async function alternar(u, valor) {
    try {
      await cambiarEstado({ variables: { id: u.id, activo: valor } })
      toast.success(valor ? `${u.nombreCompleto} puede ingresar` : `${u.nombreCompleto} ya no puede ingresar`)
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  const columnas = [
    {
      titulo: 'Usuario',
      principal: true,
      celda: (u) => (
        <span className="flex items-center gap-3">
          <span className={`grid size-9 shrink-0 place-items-center rounded-full font-display text-sm font-black ${u.activo ? 'bg-rojo-500 shadow-brillo' : 'bg-negro-700 text-texto-tenue'}`}>{u.nombreCompleto[0]?.toUpperCase()}</span>
          <span className="min-w-0"><b className="block truncate">{u.nombreCompleto}{u.id === actual.id && <span className="ml-1 text-xs font-normal text-texto-tenue">(tú)</span>}</b><span className="text-xs text-texto-tenue">@{u.username}</span></span>
        </span>
      ),
    },
    { titulo: 'Correo', celda: (u) => <span className="text-texto-suave">{u.correo}</span> },
    {
      titulo: 'Roles',
      celda: (u) => (
        <span className="flex flex-wrap gap-1">
          {u.roles.length ? u.roles.map((r) => <span key={r.id} className={`border px-2 py-0.5 text-[11px] font-semibold ${r.nombre === 'Administrador' ? 'border-rojo-500/50 text-rojo-300' : 'border-white/15 text-texto-suave'}`}>{r.nombre}</span>) : <span className="text-xs text-amber-300">Sin rol</span>}
        </span>
      ),
    },
    { titulo: 'Último acceso', celda: (u) => <span className="text-xs text-texto-tenue">{u.ultimoAcceso ? fechaHora(u.ultimoAcceso) : 'Nunca'}</span> },
    { titulo: 'Activo', celda: (u) => <Interruptor chico activo={u.activo} deshabilitado={!puedeEditar || u.id === actual.id} alCambiar={(v) => alternar(u, v)} etiqueta={`Activar ${u.nombreCompleto}`} /> },
  ]

  return (
    <>
      <EncabezadoPanel titulo="Usuarios" texto="Personal con acceso al panel. Lo que cada uno puede hacer depende de sus roles.">
        {tienePermiso('usuarios.add_usuario') && <Boton onClick={() => setEditando('nuevo')}><Plus className="size-4" /> Nuevo usuario</Boton>}
      </EncabezadoPanel>
      <div className="mb-5 flex flex-wrap gap-2">
        <Buscador valor={busqueda} alCambiar={setBusqueda} placeholder="Nombre, usuario o correo…" className="w-full sm:w-72" />
        <Selector etiqueta="Estado" valor={activo} alCambiar={setActivo} opciones={[['true', 'Activos'], ['false', 'Inactivos']]} />
      </div>
      <Tabla columnas={columnas} filas={datos?.usuarios} cargando={loading} alAbrir={puedeEditar ? setEditando : undefined} />
      <PanelLateral abierto={Boolean(editando)} alCerrar={() => setEditando(null)} titulo={editando === 'nuevo' ? 'Nuevo usuario' : 'Editar usuario'} subtitulo={editando !== 'nuevo' ? editando?.nombreCompleto : undefined} ancho="max-w-lg">
        {editando && datos && <Editor key={editando === 'nuevo' ? 'nuevo' : editando.id} usuario={editando === 'nuevo' ? null : editando} roles={datos.roles} alTerminar={() => { setEditando(null); refetch() }} />}
      </PanelLateral>
    </>
  )
}
