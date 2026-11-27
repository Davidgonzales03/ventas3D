import { gql } from '@apollo/client'
import { Store } from 'lucide-react'

import Maestro from '@/components/panel/Maestro'

const decimalONulo = (v) => (v === '' || v === null || v === undefined ? null : String(v))

const CONFIG = {
  titulo: 'Almacenes',
  texto: 'Dónde se guarda el stock. El marcado como tienda es el punto de retiro y el origen del delivery.',
  nombre: 'Almacén',
  nuevo: 'Nuevo almacén',
  vacio: 'Todavía no hay almacenes.',
  permisos: { crear: 'inventario.add_almacen', editar: 'inventario.change_almacen', eliminar: 'inventario.delete_almacen' },
  consulta: gql`query AlmacenesPanel { almacenes(incluirInactivos: true) { id nombre ubicacion latitud longitud esTienda activo cantidadProductos } }`,
  crear: gql`mutation CrearAlmacen($datos: AlmacenInput!) { crearAlmacen(datos: $datos) { id } }`,
  actualizar: gql`mutation ActualizarAlmacen($id: ID!, $datos: ActualizarAlmacenInput!) { actualizarAlmacen(id: $id, datos: $datos) { id nombre ubicacion latitud longitud esTienda activo } }`,
  eliminar: gql`mutation EliminarAlmacen($id: ID!) { eliminarAlmacen(id: $id) }`,
  extraer: (d) => d.almacenes,
  textoBusqueda: (f) => `${f.nombre} ${f.ubicacion}`,
  columnas: [
    {
      titulo: 'Almacén',
      principal: true,
      celda: (f) => (
        <span className="flex items-center gap-2">
          <b>{f.nombre}</b>
          {f.esTienda && <span className="inline-flex items-center gap-1 border border-rojo-500/40 bg-rojo-500/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-rojo-300"><Store className="size-3" /> Tienda</span>}
        </span>
      ),
    },
    { titulo: 'Ubicación', className: 'max-w-md', celda: (f) => <span className="line-clamp-2 text-texto-suave">{f.ubicacion}</span> },
    { titulo: 'Coordenadas', celda: (f) => <span className="font-mono text-xs text-texto-tenue">{f.latitud && f.longitud ? `${Number(f.latitud).toFixed(4)}, ${Number(f.longitud).toFixed(4)}` : '—'}</span> },
    { titulo: 'Productos', className: 'text-right', celda: (f) => <span className="tabular-nums">{f.cantidadProductos}</span> },
  ],
  campos: [
    { nombre: 'nombre', etiqueta: 'Nombre', requerido: true, ancho: 'completo' },
    { nombre: 'ubicacion', etiqueta: 'Dirección', requerido: true, ancho: 'completo' },
    { nombre: 'latitud', etiqueta: 'Latitud', tipo: 'numero', paso: 'any', ayuda: 'Ej.: -17.7833' },
    { nombre: 'longitud', etiqueta: 'Longitud', tipo: 'numero', paso: 'any', ayuda: 'Ej.: -63.1821' },
    { nombre: 'esTienda', etiqueta: 'Es la tienda', tipo: 'interruptor', ayuda: 'Punto de retiro y origen del delivery (solo una).', ancho: 'completo' },
    { nombre: 'activo', etiqueta: 'Activo', tipo: 'interruptor', ancho: 'completo' },
  ],
  iniciales: { nombre: '', ubicacion: '', latitud: '', longitud: '', esTienda: false, activo: true },
  desdeFila: (f) => ({ nombre: f.nombre, ubicacion: f.ubicacion, latitud: f.latitud ?? '', longitud: f.longitud ?? '', esTienda: f.esTienda, activo: f.activo }),
  validar: (v) => (Boolean(v.latitud) !== Boolean(v.longitud) ? { longitud: 'Indica latitud y longitud, o ninguna.' } : {}),
  aVariables: (valores, fila) => {
    const datos = 'latitud' in valores ? { ...valores, latitud: decimalONulo(valores.latitud), longitud: decimalONulo(valores.longitud) } : valores
    return fila ? { id: fila.id, datos } : { datos }
  },
}

export default function Almacenes() {
  return <Maestro config={CONFIG} />
}
