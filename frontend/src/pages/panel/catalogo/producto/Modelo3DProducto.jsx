import { gql } from '@apollo/client'
import { useMutation } from '@apollo/client/react'
import { motion } from 'motion/react'
import { Box, Save, Trash2 } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { toast } from 'sonner'

import { useAuth } from '@/auth/contexto'
import CampoArchivo from '@/components/panel/CampoArchivo'
import FormularioCampos from '@/components/panel/FormularioCampos'
import Seccion from '@/components/panel/Seccion'
import Boton from '@/components/ui/Boton'
import Dialogo from '@/components/ui/Dialogo'
import { mensajeError } from '@/utilidades/errores'

const Visor3D = lazy(() => import('@/components/visor3d/Visor3D'))

const GUARDAR = gql`
  mutation GuardarModelo3d($productoId: ID!, $datos: Modelo3DInput, $archivoGlb: Upload, $poster: Upload, $quitarPoster: Boolean!) {
    guardarModelo3d(productoId: $productoId, datos: $datos, archivoGlb: $archivoGlb, poster: $poster, quitarPoster: $quitarPoster) {
      id archivoUrl posterUrl pesoBytes escala autoRotar velocidadRotacion entorno colorFondo intensidadLuz autor licencia fuenteUrl activo
    }
  }
`
const ELIMINAR = gql`mutation EliminarModelo3d($productoId: ID!) { eliminarModelo3d(productoId: $productoId) }`

const ENTORNOS = [['STUDIO', 'Estudio'], ['CITY', 'Ciudad'], ['WAREHOUSE', 'Depósito'], ['APARTMENT', 'Departamento'], ['LOBBY', 'Lobby'], ['NIGHT', 'Noche'], ['SUNSET', 'Atardecer']]
const POR_DEFECTO = { escala: '1', autoRotar: true, velocidadRotacion: '1', entorno: 'STUDIO', colorFondo: '#111114', intensidadLuz: '1', autor: '', licencia: '', fuenteUrl: '', activo: true }
const CAMPOS_CREDITOS = [
  { nombre: 'autor', etiqueta: 'Autor del modelo' },
  { nombre: 'licencia', etiqueta: 'Licencia', ayuda: 'Ej.: CC0, CC-BY 4.0' },
  { nombre: 'fuenteUrl', etiqueta: 'Enlace a la fuente', ancho: 'completo' },
  { nombre: 'entorno', etiqueta: 'Iluminación (entorno)', tipo: 'select', opciones: ENTORNOS },
  { nombre: 'colorFondo', etiqueta: 'Color de fondo', tipo: 'color' },
  { nombre: 'autoRotar', etiqueta: 'Girar solo', tipo: 'interruptor' },
  { nombre: 'activo', etiqueta: 'Mostrar en la tienda', tipo: 'interruptor' },
]

function Deslizador({ etiqueta, valor, min, max, paso, alCambiar, sufijo = '' }) {
  return (
    <label className="block">
      <span className="flex justify-between text-xs uppercase tracking-widest text-texto-tenue">{etiqueta}<b className="font-mono text-white normal-case">{Number(valor).toFixed(2)}{sufijo}</b></span>
      <input type="range" min={min} max={max} step={paso} value={valor} onChange={(e) => alCambiar(e.target.value)} className="mt-2 w-full cursor-pointer accent-rojo-500" />
    </label>
  )
}

const mb = (bytes) => `${(bytes / 1024 / 1024).toLocaleString('es-BO', { maximumFractionDigits: 1 })} MB`

/** Subir el .glb, ajustar cómo se ve (luz, escala, giro, fondo) y verlo al instante antes de guardar. */
export default function Modelo3DProducto({ producto, alCambiar }) {
  const { tienePermiso } = useAuth()
  const guardado = producto.modelo3d
  const [ajustes, setAjustes] = useState(() => (guardado ? Object.fromEntries(Object.keys(POR_DEFECTO).map((k) => [k, guardado[k]])) : POR_DEFECTO))
  const [glb, setGlb] = useState(null)
  const [glbUrl, setGlbUrl] = useState(null)
  const [poster, setPoster] = useState(null)
  const [eliminando, setEliminando] = useState(false)
  const [guardar, { loading: guardando }] = useMutation(GUARDAR)
  const [eliminar, { loading: eliminandoModelo }] = useMutation(ELIMINAR)
  const puedeGuardar = tienePermiso('catalogo.add_modelo3d') || tienePermiso('catalogo.change_modelo3d')

  useEffect(() => () => glbUrl && URL.revokeObjectURL(glbUrl), [glbUrl])

  function elegirGlb(archivo) {
    setGlb(archivo)
    setGlbUrl(archivo ? URL.createObjectURL(archivo) : null)
  }

  const cambiar = (nombre, valor) => setAjustes((a) => ({ ...a, [nombre]: valor }))
  const archivoVista = glbUrl ?? guardado?.archivoUrl
  const vista = archivoVista && { ...ajustes, archivoUrl: archivoVista, posterUrl: guardado?.posterUrl }

  async function enviar() {
    if (!guardado && !glb) {
      toast.error('Elige el archivo .glb del modelo')
      return
    }
    try {
      await guardar({ variables: { productoId: producto.id, datos: ajustes, archivoGlb: glb, poster, quitarPoster: false } })
      elegirGlb(null)
      setPoster(null)
      toast.success('Modelo 3D guardado', { description: 'Ya se ve en la ficha del producto.' })
      alCambiar()
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  async function confirmarEliminacion() {
    try {
      await eliminar({ variables: { productoId: producto.id } })
      toast.success('Modelo 3D eliminado')
      setEliminando(false)
      elegirGlb(null)
      setAjustes(POR_DEFECTO)
      alCambiar()
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_minmax(0,520px)]">
      <div className="space-y-6">
        <Seccion titulo="Archivo">
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoArchivo
              etiqueta="Modelo 3D (.glb)"
              aceptar=".glb,model/gltf-binary"
              maxMb={200}
              archivo={glb}
              alElegir={elegirGlb}
              actualUrl={guardado?.archivoUrl}
              ayuda={guardado ? `Guardado: ${mb(guardado.pesoBytes)}. Elige otro para reemplazarlo.` : 'Formato GLB de hasta 200 MB (mejor si está comprimido con Draco).'}
            />
            <CampoArchivo etiqueta="Póster (imagen mientras carga)" archivo={poster} alElegir={setPoster} actualUrl={guardado?.posterUrl} ayuda="Opcional." />
          </div>
        </Seccion>
        <Seccion titulo="Cómo se ve" retraso={0.05}>
          <div className="space-y-5">
            <Deslizador etiqueta="Tamaño" valor={ajustes.escala} min="0.1" max="5" paso="0.05" alCambiar={(v) => cambiar('escala', v)} sufijo="×" />
            <p className="-mt-3 text-xs text-texto-tenue">En realidad aumentada el producto se ve a tamaño real (el modelo debe estar en metros). Si aparece gigante o diminuto en el celular, corrígelo con este tamaño.</p>
            <Deslizador etiqueta="Intensidad de luz" valor={ajustes.intensidadLuz} min="0" max="3" paso="0.05" alCambiar={(v) => cambiar('intensidadLuz', v)} />
            <Deslizador etiqueta="Velocidad de giro" valor={ajustes.velocidadRotacion} min="0" max="5" paso="0.1" alCambiar={(v) => cambiar('velocidadRotacion', v)} />
            <FormularioCampos campos={CAMPOS_CREDITOS} valores={ajustes} alCambiar={cambiar} />
          </div>
        </Seccion>
        {puedeGuardar && (
          <div className="flex flex-wrap justify-end gap-2">
            {guardado && tienePermiso('catalogo.delete_modelo3d') && <Boton variante="fantasma" onClick={() => setEliminando(true)}><Trash2 className="size-4" /> Quitar modelo</Boton>}
            <Boton cargando={guardando} onClick={enviar}><Save className="size-4" /> Guardar modelo 3D</Boton>
          </div>
        )}
      </div>

      <div className="xl:sticky xl:top-24 xl:self-start">
        <Seccion titulo={glb ? 'Vista previa (sin guardar)' : 'Vista previa'} retraso={0.1}>
          {vista ? (
            <div className="corte-diagonal overflow-hidden border border-white/5">
              <Suspense fallback={<div className="grid aspect-square place-items-center bg-negro-900 text-sm text-texto-tenue">Preparando visor 3D…</div>}>
                <Visor3D key={`${archivoVista}-${ajustes.autoRotar}`} modelo={vista} nombre={producto.nombre} />
              </Suspense>
            </div>
          ) : (
            <div className="grid aspect-square place-items-center border border-dashed border-white/10 bg-negro-950 text-center">
              <div>
                <motion.span animate={{ rotateY: 360 }} transition={{ duration: 6, repeat: Infinity, ease: 'linear' }} className="inline-block" style={{ transformPerspective: 600 }}>
                  <Box className="size-16 text-rojo-500/60" />
                </motion.span>
                <p className="mt-4 text-sm text-texto-suave">Elige un archivo .glb para verlo aquí en 3D.</p>
              </div>
            </div>
          )}
        </Seccion>
      </div>

      <Dialogo
        abierto={eliminando}
        alCerrar={() => setEliminando(false)}
        titulo="¿Quitar el modelo 3D?"
        acciones={(
          <>
            <Boton variante="fantasma" onClick={() => setEliminando(false)}>Volver</Boton>
            <Boton cargando={eliminandoModelo} onClick={confirmarEliminacion}>Quitar</Boton>
          </>
        )}
      >
        La ficha del producto volverá a mostrar solo fotos. El archivo se borra del servidor.
      </Dialogo>
    </div>
  )
}
