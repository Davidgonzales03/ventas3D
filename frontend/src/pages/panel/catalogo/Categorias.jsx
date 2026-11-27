import { gql } from '@apollo/client'

import Maestro from '@/components/panel/Maestro'

const CONFIG = {
  titulo: 'Categorías',
  texto: 'Agrupan los productos en la tienda (menú, filtros y página de inicio).',
  nombre: 'Categoría',
  genero: 'a',
  nuevo: 'Nueva categoría',
  vacio: 'Todavía no hay categorías.',
  permisos: { crear: 'catalogo.add_categoria', editar: 'catalogo.change_categoria', eliminar: 'catalogo.delete_categoria' },
  consulta: gql`query CategoriasPanel { categorias(incluirInactivas: true) { id nombre slug descripcion activo cantidadProductos } }`,
  crear: gql`mutation CrearCategoria($datos: CategoriaInput!) { crearCategoria(datos: $datos) { id } }`,
  actualizar: gql`mutation ActualizarCategoria($id: ID!, $datos: ActualizarCategoriaInput!) { actualizarCategoria(id: $id, datos: $datos) { id nombre slug descripcion activo } }`,
  eliminar: gql`mutation EliminarCategoria($id: ID!) { eliminarCategoria(id: $id) }`,
  extraer: (d) => d.categorias,
  textoBusqueda: (f) => `${f.nombre} ${f.descripcion}`,
  columnas: [
    { titulo: 'Nombre', principal: true, celda: (f) => <span><b className="block">{f.nombre}</b><span className="text-xs text-texto-tenue">/{f.slug}</span></span> },
    { titulo: 'Descripción', className: 'max-w-md', celda: (f) => <span className="line-clamp-2 text-texto-suave">{f.descripcion || '—'}</span> },
    { titulo: 'Productos', className: 'text-right', celda: (f) => <span className="tabular-nums">{f.cantidadProductos}</span> },
  ],
  campos: [
    { nombre: 'nombre', etiqueta: 'Nombre', requerido: true, ancho: 'completo' },
    { nombre: 'descripcion', etiqueta: 'Descripción', tipo: 'area', filas: 3 },
    { nombre: 'activo', etiqueta: 'Visible en la tienda', tipo: 'interruptor', ancho: 'completo' },
  ],
  iniciales: { nombre: '', descripcion: '', activo: true },
  desdeFila: (f) => ({ nombre: f.nombre, descripcion: f.descripcion, activo: f.activo }),
  aVariables: (valores, fila) => (fila ? { id: fila.id, datos: valores } : { datos: valores }),
}

export default function Categorias() {
  return <Maestro config={CONFIG} />
}
