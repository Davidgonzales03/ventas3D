import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'
import { motion } from 'motion/react'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'

import { Pestanas } from '@/components/panel/Filtros'
import { formatoBs } from '@/utilidades/formato'

import DatosProducto from './producto/DatosProducto'
import GaleriaProducto from './producto/GaleriaProducto'
import Modelo3DProducto from './producto/Modelo3DProducto'

const CAMPOS_OPCIONES = `
  categorias(incluirInactivas: true) { id nombre }
  marcas(incluirInactivas: true) { id nombre }
  unidadesMedida(incluirInactivas: true) { id nombre abreviatura }
`
const PRODUCTO = gql`
  query ProductoPanel($id: ID!) {
    producto(id: $id) {
      id codigo nombre slug modelo descripcion garantiaMeses estado precioVenta precioCompra destacado esPreventa fechaLanzamiento imagenUrl stockTotal
      categoria { id nombre } marca { id nombre } unidadMedida { id nombre abreviatura } especificaciones { nombre valor }
      imagenes { id url textoAlternativo orden }
      modelo3d { id archivoUrl posterUrl pesoBytes escala autoRotar velocidadRotacion entorno colorFondo intensidadLuz autor licencia fuenteUrl activo }
    }
    ${CAMPOS_OPCIONES}
  }
`
const SOLO_OPCIONES = gql`query OpcionesProducto { ${CAMPOS_OPCIONES} }`

const PESTANAS = [
  { valor: 'datos', texto: 'Datos' },
  { valor: 'imagenes', texto: 'Fotos' },
  { valor: 'modelo3d', texto: 'Modelo 3D' },
]

export default function ProductoEditor() {
  const { id } = useParams()
  const nuevo = id === 'nuevo'
  const [parametros, setParametros] = useSearchParams()
  const pestana = nuevo ? 'datos' : parametros.get('pestana') ?? 'datos'
  const { data, loading, refetch } = useQuery(nuevo ? SOLO_OPCIONES : PRODUCTO, { variables: nuevo ? {} : { id }, fetchPolicy: 'cache-and-network' })
  const producto = data?.producto
  const opciones = data && { categorias: data.categorias, marcas: data.marcas, unidades: data.unidadesMedida }

  if (!data && loading) return <div className="h-96 animate-pulse bg-negro-850" />
  if (!nuevo && !producto) return <p className="text-texto-suave">El producto no existe.</p>

  return (
    <div className="space-y-6">
      <Link to="/panel/productos" className="inline-flex items-center gap-2 text-sm text-texto-suave hover:text-white"><ArrowLeft className="size-4" /> Productos</Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <motion.h1 initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} className="text-2xl uppercase sm:text-3xl">{nuevo ? 'Nuevo producto' : producto.nombre}</motion.h1>
          {!nuevo && <p className="mt-1 text-sm text-texto-tenue">{producto.codigo} · {formatoBs(producto.precioVenta)} · {producto.stockTotal} en stock</p>}
        </div>
        {!nuevo && <a href={`/producto/${producto.slug}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm font-semibold text-rojo-300 hover:underline">Ver en la tienda <ExternalLink className="size-4" /></a>}
      </div>

      {!nuevo && <Pestanas id="producto" opciones={PESTANAS} valor={pestana} alCambiar={(p) => setParametros({ pestana: p }, { replace: true })} />}

      <motion.div key={pestana} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        {pestana === 'datos' && <DatosProducto key={producto?.id ?? 'nuevo'} producto={producto} opciones={opciones} alGuardar={() => refetch()} />}
        {pestana === 'imagenes' && producto && <GaleriaProducto producto={producto} alCambiar={() => refetch()} />}
        {pestana === 'modelo3d' && producto && <Modelo3DProducto producto={producto} alCambiar={() => refetch()} />}
      </motion.div>
    </div>
  )
}
