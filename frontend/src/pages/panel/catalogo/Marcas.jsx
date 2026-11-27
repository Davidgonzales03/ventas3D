import { gql } from '@apollo/client'
import { ExternalLink } from 'lucide-react'

import Maestro from '@/components/panel/Maestro'

const CONFIG = {
  titulo: 'Marcas',
  texto: 'Fabricantes de los productos. El logo aparece en la tienda.',
  nombre: 'Marca',
  genero: 'a',
  nuevo: 'Nueva marca',
  vacio: 'Todavía no hay marcas.',
  permisos: { crear: 'catalogo.add_marca', editar: 'catalogo.change_marca', eliminar: 'catalogo.delete_marca' },
  consulta: gql`query MarcasPanel { marcas(incluirInactivas: true) { id nombre origen web activo logoUrl } }`,
  crear: gql`mutation CrearMarca($datos: MarcaInput!, $logo: Upload) { crearMarca(datos: $datos, logo: $logo) { id } }`,
  actualizar: gql`
    mutation ActualizarMarca($id: ID!, $datos: ActualizarMarcaInput!, $logo: Upload) {
      actualizarMarca(id: $id, datos: $datos, logo: $logo) { id nombre origen web activo logoUrl }
    }
  `,
  eliminar: gql`mutation EliminarMarca($id: ID!) { eliminarMarca(id: $id) }`,
  extraer: (d) => d.marcas,
  textoBusqueda: (f) => `${f.nombre} ${f.origen}`,
  columnas: [
    {
      titulo: 'Marca',
      principal: true,
      celda: (f) => (
        <span className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center bg-white/90 p-1.5">
            {f.logoUrl ? <img src={f.logoUrl} alt="" className="max-h-full max-w-full object-contain" /> : <b className="text-xs text-negro-900">{f.nombre.slice(0, 2).toUpperCase()}</b>}
          </span>
          <b>{f.nombre}</b>
        </span>
      ),
    },
    { titulo: 'Origen', celda: (f) => <span className="text-texto-suave">{f.origen || '—'}</span> },
    { titulo: 'Sitio web', celda: (f) => (f.web ? <a href={f.web} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-texto-suave hover:text-white">{f.web.replace(/^https?:\/\//, '')} <ExternalLink className="size-3" /></a> : '—') },
  ],
  campos: [
    { nombre: 'nombre', etiqueta: 'Nombre', requerido: true },
    { nombre: 'origen', etiqueta: 'País de origen' },
    { nombre: 'web', etiqueta: 'Sitio web', ancho: 'completo', ayuda: 'Ej.: https://www.asus.com' },
    { nombre: 'logo', etiqueta: 'Logo', tipo: 'archivo', ayuda: 'PNG o WEBP con fondo transparente, máx. 5 MB.' },
    { nombre: 'activo', etiqueta: 'Activa', tipo: 'interruptor', ancho: 'completo' },
  ],
  iniciales: { nombre: '', origen: '', web: '', logo: null, activo: true },
  desdeFila: (f) => ({ nombre: f.nombre, origen: f.origen, web: f.web, logo: null, activo: f.activo }),
  archivosDeFila: (f) => ({ logo: f.logoUrl }),
  aVariables: ({ logo, ...datos }, fila) => (fila ? { id: fila.id, datos, logo: logo ?? null } : { datos, logo: logo ?? null }),
}

export default function Marcas() {
  return <Maestro config={CONFIG} />
}
