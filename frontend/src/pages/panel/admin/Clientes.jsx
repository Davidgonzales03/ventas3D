import { gql } from '@apollo/client'
import { useMutation, useQuery } from '@apollo/client/react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { useAuth } from '@/auth/contexto'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import { Buscador } from '@/components/panel/Filtros'
import Interruptor from '@/components/panel/Interruptor'
import Tabla from '@/components/panel/Tabla'
import { useConEspera } from '@/hooks/useConEspera'
import { DEPARTAMENTOS } from '@/utilidades/catalogo'
import { mensajeError } from '@/utilidades/errores'
import { fechaCorta } from '@/utilidades/estados'

const CLIENTES = gql`query ClientesPanel($busqueda: String) { clientes(busqueda: $busqueda) { id nombre apellido ci celular correo ciudad departamento creadoEn activo } }`
const ESTADO = gql`mutation CambiarEstadoCliente($id: ID!, $activo: Boolean!) { cambiarEstadoCliente(id: $id, activo: $activo) { id activo } }`

export default function Clientes() {
  const navigate = useNavigate()
  const { tienePermiso } = useAuth()
  const [busqueda, setBusqueda] = useState('')
  const busquedaEnEspera = useConEspera(busqueda, 300)
  const { data, previousData, loading } = useQuery(CLIENTES, { variables: { busqueda: busquedaEnEspera || null }, fetchPolicy: 'cache-and-network' })
  const [cambiarEstado] = useMutation(ESTADO)
  const datos = data ?? previousData
  const verPedidos = tienePermiso('ventas.view_notaventa')

  async function alternar(c, activo) {
    try {
      await cambiarEstado({ variables: { id: c.id, activo } })
      toast.success(activo ? `${c.nombre} puede volver a comprar` : `Cuenta de ${c.nombre} bloqueada`)
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  const columnas = [
    { titulo: 'Cliente', principal: true, celda: (c) => <span><b className="block">{c.nombre} {c.apellido}</b>{c.ci && <span className="text-xs text-texto-tenue">CI {c.ci}</span>}</span> },
    { titulo: 'Celular', celda: (c) => <a href={`https://wa.me/591${c.celular}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="text-texto-suave hover:text-emerald-300">{c.celular}</a> },
    { titulo: 'Correo', celda: (c) => <span className="text-texto-suave">{c.correo}</span> },
    { titulo: 'Ciudad', celda: (c) => <span className="text-texto-suave">{c.ciudad || '—'}, {DEPARTAMENTOS[c.departamento]}</span> },
    { titulo: 'Cliente desde', celda: (c) => <span className="text-xs text-texto-tenue">{fechaCorta(c.creadoEn)}</span> },
    { titulo: 'Activo', celda: (c) => <Interruptor chico activo={c.activo} deshabilitado={!tienePermiso('usuarios.change_cliente')} alCambiar={(v) => alternar(c, v)} etiqueta={`Activar a ${c.nombre}`} /> },
  ]

  return (
    <>
      <EncabezadoPanel titulo="Clientes" texto={verPedidos ? 'Cuentas registradas en la tienda. Toca un cliente para ver sus pedidos.' : 'Cuentas registradas en la tienda.'} />
      <Buscador valor={busqueda} alCambiar={setBusqueda} placeholder="Nombre, CI, celular o correo…" className="mb-5 w-full sm:w-80" />
      <Tabla
        columnas={columnas}
        filas={datos?.clientes}
        cargando={loading}
        alAbrir={verPedidos ? (c) => navigate(`/panel/pedidos?clienteId=${c.id}`) : undefined}
        vacio={busqueda ? 'Ningún cliente coincide con la búsqueda.' : 'Todavía no hay clientes registrados.'}
      />
    </>
  )
}
