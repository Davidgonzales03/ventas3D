import { gql } from '@apollo/client'
import { useMutation } from '@apollo/client/react'
import { AnimatePresence, Reorder } from 'motion/react'
import { GripVertical, ImagePlus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { useAuth } from '@/auth/contexto'
import CampoArchivo from '@/components/panel/CampoArchivo'
import Seccion from '@/components/panel/Seccion'
import Boton from '@/components/ui/Boton'
import Campo from '@/components/ui/Campo'
import { mensajeError } from '@/utilidades/errores'

const AGREGAR = gql`
  mutation AgregarImagenProducto($productoId: ID!, $imagen: Upload!, $textoAlternativo: String!) {
    agregarImagenProducto(productoId: $productoId, imagen: $imagen, textoAlternativo: $textoAlternativo) { id url textoAlternativo orden }
  }
`
const ACTUALIZAR = gql`mutation ActualizarImagenProducto($id: ID!, $datos: ActualizarImagenProductoInput!) { actualizarImagenProducto(id: $id, datos: $datos) { id textoAlternativo orden } }`
const ELIMINAR = gql`mutation EliminarImagenProducto($id: ID!) { eliminarImagenProducto(id: $id) }`
const MAXIMO = 10

/** Galería de fotos extra: subir, arrastrar para ordenar (se guarda al soltar) y eliminar. */
export default function GaleriaProducto({ producto, alCambiar }) {
  const { tienePermiso } = useAuth()
  const [imagenes, setImagenes] = useState(() => [...producto.imagenes].sort((a, b) => a.orden - b.orden))
  const [nueva, setNueva] = useState(null)
  const [texto, setTexto] = useState('')
  const [agregar, { loading: subiendo }] = useMutation(AGREGAR)
  const [actualizar] = useMutation(ACTUALIZAR)
  const [eliminar] = useMutation(ELIMINAR)
  const puedeAgregar = tienePermiso('catalogo.add_productoimagen') && imagenes.length < MAXIMO
  const puedeOrdenar = tienePermiso('catalogo.change_productoimagen')

  async function subir() {
    try {
      const { data } = await agregar({ variables: { productoId: producto.id, imagen: nueva, textoAlternativo: texto.trim() || producto.nombre } })
      setImagenes((l) => [...l, data.agregarImagenProducto])
      setNueva(null)
      setTexto('')
      toast.success('Foto agregada')
      alCambiar()
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  async function guardarOrden() {
    const cambios = imagenes.map((img, i) => ({ img, orden: i + 1 })).filter(({ img, orden }) => img.orden !== orden)
    if (!cambios.length) return
    try {
      await Promise.all(cambios.map(({ img, orden }) => actualizar({ variables: { id: img.id, datos: { orden } } })))
      setImagenes((l) => l.map((img, i) => ({ ...img, orden: i + 1 })))
      toast.success('Orden guardado')
      alCambiar()
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  async function quitar(imagen) {
    try {
      await eliminar({ variables: { id: imagen.id } })
      setImagenes((l) => l.filter((i) => i.id !== imagen.id))
      toast.success('Foto eliminada')
      alCambiar()
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <Seccion titulo={`Galería (${imagenes.length}/${MAXIMO})`}>
        {imagenes.length === 0 && <p className="py-10 text-center text-sm text-texto-tenue">Sin fotos extra. La imagen principal se cambia en “Datos”.</p>}
        <Reorder.Group axis="y" values={imagenes} onReorder={puedeOrdenar ? setImagenes : () => {}} className="space-y-2">
          <AnimatePresence initial={false}>
            {imagenes.map((img, i) => (
              <Reorder.Item
                key={img.id}
                value={img}
                drag={puedeOrdenar ? 'y' : false}
                onDragEnd={guardarOrden}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, x: 40 }}
                whileDrag={{ scale: 1.03, boxShadow: '0 12px 30px -10px rgb(227 20 28 / 0.55)', zIndex: 10 }}
                className="flex cursor-grab items-center gap-3 border border-white/10 bg-negro-900 p-2 active:cursor-grabbing"
              >
                <GripVertical className="size-4 shrink-0 text-texto-tenue" />
                <span className="w-5 text-center font-display text-sm font-black text-texto-tenue">{i + 1}</span>
                <img src={img.url} alt={img.textoAlternativo} draggable={false} className="size-16 shrink-0 bg-negro-800 object-cover" />
                <span className="min-w-0 flex-1 truncate text-sm text-texto-suave">{img.textoAlternativo}</span>
                {tienePermiso('catalogo.delete_productoimagen') && (
                  <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => quitar(img)} aria-label="Eliminar foto" className="grid size-9 shrink-0 cursor-pointer place-items-center text-texto-tenue hover:bg-rojo-500/15 hover:text-rojo-300"><Trash2 className="size-4" /></button>
                )}
              </Reorder.Item>
            ))}
          </AnimatePresence>
        </Reorder.Group>
        {imagenes.length > 1 && puedeOrdenar && <p className="mt-3 text-xs text-texto-tenue">Arrastra las fotos para cambiar el orden en la ficha del producto.</p>}
      </Seccion>

      {puedeAgregar && (
        <Seccion titulo="Agregar foto" retraso={0.1}>
          <div className="space-y-4">
            <CampoArchivo archivo={nueva} alElegir={setNueva} alto="h-48" ayuda="JPG, PNG o WEBP de hasta 5 MB." />
            <Campo etiqueta="Descripción de la foto" value={texto} onChange={(e) => setTexto(e.target.value)} ayuda="Para lectores de pantalla y buscadores." />
            <Boton onClick={subir} disabled={!nueva} cargando={subiendo} className="w-full"><ImagePlus className="size-4" /> Subir foto</Boton>
          </div>
        </Seccion>
      )}
    </div>
  )
}
