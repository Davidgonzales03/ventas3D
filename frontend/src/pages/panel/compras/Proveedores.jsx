import { gql } from '@apollo/client'
import { Phone } from 'lucide-react'

import Maestro from '@/components/panel/Maestro'

const CONFIG = {
  titulo: 'Proveedores',
  texto: 'Empresas a las que se compra mercadería.',
  nombre: 'Proveedor',
  nuevo: 'Nuevo proveedor',
  vacio: 'Todavía no hay proveedores.',
  permisos: { crear: 'compras.add_proveedor', editar: 'compras.change_proveedor', eliminar: 'compras.delete_proveedor' },
  consulta: gql`query ProveedoresPanel { proveedores(incluirInactivos: true) { id empresa contacto nit telefono correo direccion activo cantidadCompras } }`,
  crear: gql`mutation CrearProveedor($datos: ProveedorInput!) { crearProveedor(datos: $datos) { id } }`,
  actualizar: gql`
    mutation ActualizarProveedor($id: ID!, $datos: ActualizarProveedorInput!) {
      actualizarProveedor(id: $id, datos: $datos) { id empresa contacto nit telefono correo direccion activo }
    }
  `,
  eliminar: gql`mutation EliminarProveedor($id: ID!) { eliminarProveedor(id: $id) }`,
  // Maestro usa `nombre` para los mensajes: aquí es la empresa
  extraer: (d) => d.proveedores.map((p) => ({ ...p, nombre: p.empresa })),
  textoBusqueda: (f) => `${f.empresa} ${f.contacto} ${f.nit ?? ''}`,
  columnas: [
    { titulo: 'Empresa', principal: true, celda: (f) => <span><b className="block">{f.empresa}</b>{f.nit && <span className="text-xs text-texto-tenue">NIT {f.nit}</span>}</span> },
    { titulo: 'Contacto', celda: (f) => <span className="text-texto-suave">{f.contacto || '—'}</span> },
    { titulo: 'Teléfono', celda: (f) => (f.telefono ? <a href={`tel:${f.telefono}`} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-texto-suave hover:text-white"><Phone className="size-3" /> {f.telefono}</a> : '—') },
    { titulo: 'Correo', celda: (f) => <span className="text-texto-suave">{f.correo || '—'}</span> },
    { titulo: 'Compras', className: 'text-right', celda: (f) => <span className="tabular-nums">{f.cantidadCompras}</span> },
  ],
  campos: [
    { nombre: 'empresa', etiqueta: 'Empresa', requerido: true, ancho: 'completo' },
    { nombre: 'nit', etiqueta: 'NIT' },
    { nombre: 'contacto', etiqueta: 'Persona de contacto' },
    { nombre: 'telefono', etiqueta: 'Teléfono' },
    { nombre: 'correo', etiqueta: 'Correo' },
    { nombre: 'direccion', etiqueta: 'Dirección', ancho: 'completo' },
    { nombre: 'activo', etiqueta: 'Activo', tipo: 'interruptor', ancho: 'completo' },
  ],
  iniciales: { empresa: '', nit: '', contacto: '', telefono: '', correo: '', direccion: '', activo: true },
  desdeFila: (f) => ({ empresa: f.empresa, nit: f.nit ?? '', contacto: f.contacto, telefono: f.telefono, correo: f.correo, direccion: f.direccion, activo: f.activo }),
  aVariables: (valores, fila) => {
    const datos = 'nit' in valores ? { ...valores, nit: valores.nit.trim() || null } : valores
    return fila ? { id: fila.id, datos } : { datos }
  },
}

export default function Proveedores() {
  return <Maestro config={CONFIG} />
}
