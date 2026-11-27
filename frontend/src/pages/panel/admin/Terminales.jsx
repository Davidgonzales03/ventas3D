import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'

import Maestro from '@/components/panel/Maestro'
import { DEPARTAMENTOS } from '@/utilidades/catalogo'

const TERMINALES = gql`
  query TerminalesPanel {
    terminales(incluirInactivas: true) { id nombre departamento ciudad direccion activo flotas { id nombre } }
  }
`

const TERMINAL = {
  titulo: 'Terminales de buses',
  texto: 'Donde el cliente recoge su pedido en otro departamento. Solo se muestran las activas que tengan al menos una flota.',
  nombre: 'Terminal',
  genero: 'a',
  nuevo: 'Nueva terminal',
  vacio: 'Sin terminales: los clientes no podrán pedir envíos a otros departamentos.',
  permisos: { crear: 'ventas.add_terminalbuses', editar: 'ventas.change_terminalbuses', eliminar: 'ventas.delete_terminalbuses' },
  consulta: TERMINALES,
  crear: gql`mutation CrearTerminal($datos: TerminalInput!) { crearTerminal(datos: $datos) { id } }`,
  actualizar: gql`
    mutation ActualizarTerminal($id: ID!, $datos: ActualizarTerminalInput!) {
      actualizarTerminal(id: $id, datos: $datos) { id nombre departamento ciudad direccion activo }
    }
  `,
  eliminar: gql`mutation EliminarTerminal($id: ID!) { eliminarTerminal(id: $id) }`,
  extraer: (d) => d.terminales,
  textoBusqueda: (f) => `${f.nombre} ${f.ciudad} ${DEPARTAMENTOS[f.departamento]}`,
  columnas: [
    { titulo: 'Terminal', principal: true, celda: (f) => <span><b>{f.nombre}</b><span className="block text-xs text-texto-tenue">{f.direccion || 'Sin dirección'}</span></span> },
    { titulo: 'Ciudad', celda: (f) => <span className="text-texto-suave">{f.ciudad}, {DEPARTAMENTOS[f.departamento]}</span> },
    { titulo: 'Flotas', celda: (f) => <span className={f.flotas.length ? 'text-texto-suave' : 'text-amber-300'}>{f.flotas.length ? f.flotas.map((x) => x.nombre).join(', ') : 'Ninguna'}</span> },
  ],
  campos: [
    { nombre: 'nombre', etiqueta: 'Nombre', requerido: true, ancho: 'completo' },
    { nombre: 'departamento', etiqueta: 'Departamento', tipo: 'select', requerido: true, opciones: Object.entries(DEPARTAMENTOS) },
    { nombre: 'ciudad', etiqueta: 'Ciudad', requerido: true },
    { nombre: 'direccion', etiqueta: 'Dirección', ancho: 'completo', ayuda: 'Se muestra al cliente para que sepa dónde recoger.' },
    { nombre: 'activo', etiqueta: 'Activa', tipo: 'interruptor', ancho: 'completo' },
  ],
  iniciales: { nombre: '', departamento: '', ciudad: '', direccion: '', activo: true },
  desdeFila: (f) => ({ nombre: f.nombre, departamento: f.departamento, ciudad: f.ciudad, direccion: f.direccion, activo: f.activo }),
  aVariables: (valores, fila) => (fila ? { id: fila.id, datos: valores } : { datos: valores }),
}

function configFlotas(terminales) {
  const opciones = terminales.map((t) => [t.id, `${t.ciudad} · ${t.nombre}`])
  return {
    titulo: 'Flotas',
    texto: 'Empresas de buses que llevan las encomiendas desde la Terminal Bimodal de Santa Cruz. Marca a qué terminales llega cada una.',
    nombre: 'Flota',
    genero: 'a',
    nuevo: 'Nueva flota',
    vacio: 'Sin flotas registradas.',
    permisos: { crear: 'ventas.add_flota', editar: 'ventas.change_flota', eliminar: 'ventas.delete_flota' },
    consulta: gql`query FlotasPanel { flotas(incluirInactivas: true) { id nombre telefono activo terminales { id ciudad } } }`,
    crear: gql`mutation CrearFlota($datos: FlotaInput!) { crearFlota(datos: $datos) { id } }`,
    actualizar: gql`
      mutation ActualizarFlota($id: ID!, $datos: ActualizarFlotaInput!) {
        actualizarFlota(id: $id, datos: $datos) { id nombre telefono activo terminales { id ciudad } }
      }
    `,
    eliminar: gql`mutation EliminarFlota($id: ID!) { eliminarFlota(id: $id) }`,
    extraer: (d) => d.flotas,
    textoBusqueda: (f) => `${f.nombre} ${f.terminales.map((t) => t.ciudad).join(' ')}`,
    columnas: [
      { titulo: 'Flota', principal: true, celda: (f) => <b>{f.nombre}</b> },
      { titulo: 'Teléfono', celda: (f) => <span className="text-texto-suave tabular-nums">{f.telefono || '—'}</span> },
      { titulo: 'Llega a', celda: (f) => <span className="text-texto-suave">{f.terminales.map((t) => t.ciudad).join(', ') || '—'}</span> },
    ],
    campos: [
      { nombre: 'nombre', etiqueta: 'Nombre', requerido: true },
      { nombre: 'telefono', etiqueta: 'Teléfono de encomiendas' },
      { nombre: 'terminalesIds', etiqueta: 'Terminales a las que llega', tipo: 'multiple', opciones },
      { nombre: 'activo', etiqueta: 'Activa', tipo: 'interruptor', ancho: 'completo' },
    ],
    iniciales: { nombre: '', telefono: '', terminalesIds: [], activo: true },
    desdeFila: (f) => ({ nombre: f.nombre, telefono: f.telefono, terminalesIds: f.terminales.map((t) => t.id), activo: f.activo }),
    validar: (v) => (v.terminalesIds && v.terminalesIds.length === 0 ? { terminalesIds: 'Elige al menos una terminal.' } : {}),
    aVariables: (valores, fila) => (fila ? { id: fila.id, datos: valores } : { datos: valores }),
  }
}

export default function Terminales() {
  const { data } = useQuery(TERMINALES)
  return (
    <div className="space-y-14">
      <Maestro config={TERMINAL} />
      <Maestro config={configFlotas(data?.terminales ?? [])} />
    </div>
  )
}
