import { gql } from '@apollo/client'

import Maestro from '@/components/panel/Maestro'

const CONFIG = {
  titulo: 'Unidades de medida',
  texto: 'Cómo se cuenta cada producto en el inventario (unidad, caja, metro…).',
  nombre: 'Unidad',
  genero: 'a',
  nuevo: 'Nueva unidad',
  vacio: 'Todavía no hay unidades de medida.',
  permisos: { crear: 'catalogo.add_unidadmedida', editar: 'catalogo.change_unidadmedida', eliminar: 'catalogo.delete_unidadmedida' },
  consulta: gql`query UnidadesPanel { unidadesMedida(incluirInactivas: true) { id nombre abreviatura activo } }`,
  crear: gql`mutation CrearUnidadMedida($datos: UnidadMedidaInput!) { crearUnidadMedida(datos: $datos) { id } }`,
  actualizar: gql`mutation ActualizarUnidadMedida($id: ID!, $datos: ActualizarUnidadMedidaInput!) { actualizarUnidadMedida(id: $id, datos: $datos) { id nombre abreviatura activo } }`,
  eliminar: gql`mutation EliminarUnidadMedida($id: ID!) { eliminarUnidadMedida(id: $id) }`,
  extraer: (d) => d.unidadesMedida,
  textoBusqueda: (f) => `${f.nombre} ${f.abreviatura}`,
  columnas: [
    { titulo: 'Nombre', principal: true, celda: (f) => <b>{f.nombre}</b> },
    { titulo: 'Abreviatura', celda: (f) => <span className="font-mono text-texto-suave">{f.abreviatura}</span> },
  ],
  campos: [
    { nombre: 'nombre', etiqueta: 'Nombre', requerido: true },
    { nombre: 'abreviatura', etiqueta: 'Abreviatura', requerido: true, ayuda: 'Ej.: und, caja, m' },
    { nombre: 'activo', etiqueta: 'Activa', tipo: 'interruptor', ancho: 'completo' },
  ],
  iniciales: { nombre: '', abreviatura: '', activo: true },
  desdeFila: (f) => ({ nombre: f.nombre, abreviatura: f.abreviatura, activo: f.activo }),
  aVariables: (valores, fila) => (fila ? { id: fila.id, datos: valores } : { datos: valores }),
}

export default function Unidades() {
  return <Maestro config={CONFIG} />
}
