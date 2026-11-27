import { gql } from '@apollo/client'

import Maestro from '@/components/panel/Maestro'
import { DEPARTAMENTOS } from '@/utilidades/catalogo'
import { formatoBs } from '@/utilidades/formato'

const km = (v) => Number(v).toLocaleString('es-BO', { maximumFractionDigits: 1 })

const POR_DEPARTAMENTO = {
  titulo: 'Envío a departamentos',
  texto: 'Tarifa fija por transportadora a cada departamento (los días se muestran al cliente).',
  nombre: 'Tarifa',
  genero: 'a',
  nuevo: 'Nueva tarifa',
  vacio: 'Sin tarifas: los clientes no podrán pedir envío a otros departamentos.',
  permisos: { crear: 'ventas.add_tarifadepartamento', editar: 'ventas.change_tarifadepartamento', eliminar: 'ventas.delete_tarifadepartamento' },
  consulta: gql`query TarifasDepartamentoPanel { tarifasDepartamento(incluirInactivas: true) { id departamento costo diasEstimados activo } }`,
  crear: gql`mutation CrearTarifaDepartamento($datos: TarifaDepartamentoInput!) { crearTarifaDepartamento(datos: $datos) { id } }`,
  actualizar: gql`
    mutation ActualizarTarifaDepartamento($id: ID!, $datos: ActualizarTarifaDepartamentoInput!) {
      actualizarTarifaDepartamento(id: $id, datos: $datos) { id costo diasEstimados activo }
    }
  `,
  eliminar: gql`mutation EliminarTarifaDepartamento($id: ID!) { eliminarTarifaDepartamento(id: $id) }`,
  extraer: (d) => d.tarifasDepartamento.map((t) => ({ ...t, nombre: DEPARTAMENTOS[t.departamento] })),
  textoBusqueda: (f) => f.nombre,
  columnas: [
    { titulo: 'Departamento', principal: true, celda: (f) => <b>{f.nombre}</b> },
    { titulo: 'Costo', className: 'text-right', celda: (f) => <span className="font-semibold tabular-nums">{formatoBs(f.costo)}</span> },
    { titulo: 'Llega en', celda: (f) => <span className="text-texto-suave">{f.diasEstimados} {f.diasEstimados === 1 ? 'día' : 'días'}</span> },
  ],
  campos: (fila) => [
    ...(fila ? [] : [{ nombre: 'departamento', etiqueta: 'Departamento', tipo: 'select', requerido: true, opciones: Object.entries(DEPARTAMENTOS), ancho: 'completo' }]),
    { nombre: 'costo', etiqueta: 'Costo (Bs)', tipo: 'numero', requerido: true, paso: '0.01', min: '0' },
    { nombre: 'diasEstimados', etiqueta: 'Días estimados', tipo: 'numero', requerido: true, min: '1' },
    { nombre: 'activo', etiqueta: 'Activa', tipo: 'interruptor', ancho: 'completo' },
  ],
  iniciales: { departamento: '', costo: '', diasEstimados: '3', activo: true },
  desdeFila: (f) => ({ costo: f.costo, diasEstimados: String(f.diasEstimados), activo: f.activo }),
  aVariables: (valores, fila) => {
    const datos = 'diasEstimados' in valores ? { ...valores, diasEstimados: Number(valores.diasEstimados) } : valores
    return fila ? { id: fila.id, datos } : { datos }
  },
}

const POR_DISTANCIA = {
  titulo: 'Delivery en Santa Cruz',
  texto: 'Costo según la distancia en línea recta desde la tienda hasta el punto que marca el cliente en el mapa.',
  nombre: 'Rango',
  nuevo: 'Nuevo rango',
  vacio: 'Sin rangos: los clientes no podrán pedir delivery.',
  permisos: { crear: 'ventas.add_tarifadistancia', editar: 'ventas.change_tarifadistancia', eliminar: 'ventas.delete_tarifadistancia' },
  consulta: gql`query TarifasDistanciaPanel { tarifasDistancia(incluirInactivas: true) { id kmDesde kmHasta costo activo } }`,
  crear: gql`mutation CrearTarifaDistancia($datos: TarifaDistanciaInput!) { crearTarifaDistancia(datos: $datos) { id } }`,
  actualizar: gql`
    mutation ActualizarTarifaDistancia($id: ID!, $datos: ActualizarTarifaDistanciaInput!) {
      actualizarTarifaDistancia(id: $id, datos: $datos) { id kmDesde kmHasta costo activo }
    }
  `,
  eliminar: gql`mutation EliminarTarifaDistancia($id: ID!) { eliminarTarifaDistancia(id: $id) }`,
  extraer: (d) => [...d.tarifasDistancia].sort((a, b) => Number(a.kmDesde) - Number(b.kmDesde)).map((t) => ({ ...t, nombre: `${km(t.kmDesde)} a ${km(t.kmHasta)} km` })),
  textoBusqueda: (f) => f.nombre,
  columnas: [
    { titulo: 'Distancia', principal: true, celda: (f) => <b>{f.nombre}</b> },
    { titulo: 'Costo', className: 'text-right', celda: (f) => <span className="font-semibold tabular-nums">{formatoBs(f.costo)}</span> },
  ],
  campos: [
    { nombre: 'kmDesde', etiqueta: 'Desde (km)', tipo: 'numero', requerido: true, paso: '0.1', min: '0' },
    { nombre: 'kmHasta', etiqueta: 'Hasta (km)', tipo: 'numero', requerido: true, paso: '0.1', min: '0' },
    { nombre: 'costo', etiqueta: 'Costo (Bs)', tipo: 'numero', requerido: true, paso: '0.01', min: '0', ancho: 'completo' },
    { nombre: 'activo', etiqueta: 'Activo', tipo: 'interruptor', ancho: 'completo' },
  ],
  iniciales: { kmDesde: '', kmHasta: '', costo: '', activo: true },
  desdeFila: (f) => ({ kmDesde: f.kmDesde, kmHasta: f.kmHasta, costo: f.costo, activo: f.activo }),
  validar: (v) => (Number(v.kmHasta) <= Number(v.kmDesde) ? { kmHasta: 'Debe ser mayor que “desde”.' } : {}),
  aVariables: (valores, fila) => (fila ? { id: fila.id, datos: valores } : { datos: valores }),
}

export default function Tarifas() {
  return (
    <div className="space-y-14">
      <Maestro config={POR_DISTANCIA} />
      <Maestro config={POR_DEPARTAMENTO} />
    </div>
  )
}
