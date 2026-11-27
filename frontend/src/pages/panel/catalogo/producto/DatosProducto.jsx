import { gql } from '@apollo/client'
import { useMutation } from '@apollo/client/react'
import { AnimatePresence, Reorder, useDragControls } from 'motion/react'
import { GripVertical, Plus, Save, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { useAuth } from '@/auth/contexto'
import FormularioCampos from '@/components/panel/FormularioCampos'
import Seccion from '@/components/panel/Seccion'
import Boton from '@/components/ui/Boton'
import { mensajeError } from '@/utilidades/errores'

const CREAR = gql`mutation CrearProducto($datos: ProductoInput!, $imagen: Upload) { crearProducto(datos: $datos, imagen: $imagen) { id } }`
const ACTUALIZAR = gql`
  mutation ActualizarProducto($id: ID!, $datos: ActualizarProductoInput!, $imagen: Upload, $quitarImagen: Boolean!) {
    actualizarProducto(id: $id, datos: $datos, imagen: $imagen, quitarImagen: $quitarImagen) {
      id codigo nombre slug modelo descripcion garantiaMeses estado precioVenta precioCompra destacado esPreventa fechaLanzamiento imagenUrl
      categoria { id nombre } marca { id nombre } unidadMedida { id nombre abreviatura } especificaciones { nombre valor }
    }
  }
`

let siguienteClave = 0
const conClave = (e) => ({ ...e, clave: ++siguienteClave })

function valoresIniciales(producto) {
  if (!producto) {
    return {
      codigo: '', nombre: '', modelo: '', categoriaId: '', marcaId: '', unidadMedidaId: '', precioVenta: '', precioCompra: '',
      garantiaMeses: '12', descripcion: '', activo: true, destacado: false, esPreventa: false, fechaLanzamiento: '', imagen: null,
    }
  }
  return {
    codigo: producto.codigo, nombre: producto.nombre, modelo: producto.modelo, categoriaId: producto.categoria.id, marcaId: producto.marca.id,
    unidadMedidaId: producto.unidadMedida.id, precioVenta: producto.precioVenta, precioCompra: producto.precioCompra ?? '', garantiaMeses: String(producto.garantiaMeses),
    descripcion: producto.descripcion, activo: producto.estado === 'ACTIVO', destacado: producto.destacado, esPreventa: producto.esPreventa,
    fechaLanzamiento: producto.fechaLanzamiento ?? '', imagen: null,
  }
}

function FilaEspecificacion({ item, alCambiar, alQuitar }) {
  const controles = useDragControls()
  return (
    <Reorder.Item
      value={item}
      dragListener={false}
      dragControls={controles}
      initial={{ opacity: 0, x: -16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 16, height: 0 }}
      whileDrag={{ scale: 1.02, boxShadow: '0 10px 30px -10px rgb(227 20 28 / 0.5)' }}
      className="flex items-center gap-2 border border-white/10 bg-negro-900 p-2"
    >
      <button type="button" onPointerDown={(e) => controles.start(e)} aria-label="Arrastrar para ordenar" className="grid size-8 shrink-0 cursor-grab touch-none place-items-center text-texto-tenue hover:text-white active:cursor-grabbing"><GripVertical className="size-4" /></button>
      <input value={item.nombre} onChange={(e) => alCambiar({ ...item, nombre: e.target.value })} placeholder="Ej.: Procesador" aria-label="Característica" className="h-10 w-2/5 min-w-0 border border-white/10 bg-negro-950 px-3 text-sm outline-none focus:border-rojo-500" />
      <input value={item.valor} onChange={(e) => alCambiar({ ...item, valor: e.target.value })} placeholder="Ej.: Intel Core i7-13700H" aria-label="Valor" className="h-10 min-w-0 flex-1 border border-white/10 bg-negro-950 px-3 text-sm outline-none focus:border-rojo-500" />
      <button type="button" onClick={alQuitar} aria-label="Quitar" className="grid size-8 shrink-0 cursor-pointer place-items-center text-texto-tenue hover:text-rojo-300"><Trash2 className="size-4" /></button>
    </Reorder.Item>
  )
}

/** Datos generales + especificaciones técnicas. Al crear, lleva a la pestaña de imágenes. */
export default function DatosProducto({ producto, opciones, alGuardar }) {
  const navigate = useNavigate()
  const { tienePermiso } = useAuth()
  const [valores, setValores] = useState(() => valoresIniciales(producto))
  const [especificaciones, setEspecificaciones] = useState(() => (producto?.especificaciones ?? []).map(conClave))
  const [errores, setErrores] = useState({})
  const [crear, { loading: creando }] = useMutation(CREAR)
  const [actualizar, { loading: actualizando }] = useMutation(ACTUALIZAR)
  const puedeGuardar = tienePermiso(producto ? 'catalogo.change_producto' : 'catalogo.add_producto')

  const campos = [
    { nombre: 'nombre', etiqueta: 'Nombre', requerido: true, ancho: 'completo' },
    { nombre: 'codigo', etiqueta: 'Código interno', requerido: true },
    { nombre: 'modelo', etiqueta: 'Modelo del fabricante' },
    { nombre: 'categoriaId', etiqueta: 'Categoría', tipo: 'select', requerido: true, opciones: opciones.categorias.map((c) => [c.id, c.nombre]) },
    { nombre: 'marcaId', etiqueta: 'Marca', tipo: 'select', requerido: true, opciones: opciones.marcas.map((m) => [m.id, m.nombre]) },
    { nombre: 'precioVenta', etiqueta: 'Precio de venta (Bs)', tipo: 'numero', requerido: true, paso: '0.01', min: '0' },
    { nombre: 'precioCompra', etiqueta: 'Precio de compra (Bs)', tipo: 'numero', paso: '0.01', min: '0', ayuda: 'Solo lo ve el personal.' },
    { nombre: 'unidadMedidaId', etiqueta: 'Unidad de medida', tipo: 'select', requerido: true, opciones: opciones.unidades.map((u) => [u.id, `${u.nombre} (${u.abreviatura})`]) },
    { nombre: 'garantiaMeses', etiqueta: 'Garantía (meses)', tipo: 'numero', min: '0' },
    { nombre: 'descripcion', etiqueta: 'Descripción', tipo: 'area', filas: 5 },
    { nombre: 'imagen', etiqueta: 'Imagen principal', tipo: 'archivo', ayuda: 'JPG, PNG o WEBP de hasta 5 MB. Se ve en el catálogo y en el carrito.' },
    { nombre: 'activo', etiqueta: 'Visible en la tienda', tipo: 'interruptor' },
    { nombre: 'destacado', etiqueta: 'Destacado en el inicio', tipo: 'interruptor' },
    { nombre: 'esPreventa', etiqueta: 'En preventa', tipo: 'interruptor', ayuda: 'Se reserva pagando antes de que llegue.' },
    ...(valores.esPreventa ? [{ nombre: 'fechaLanzamiento', etiqueta: 'Fecha estimada de llegada', tipo: 'fecha', requerido: true }] : []),
  ]

  async function guardar(e) {
    e.preventDefault()
    const faltan = Object.fromEntries(campos.filter((c) => c.requerido && !String(valores[c.nombre] ?? '').trim()).map((c) => [c.nombre, 'Obligatorio']))
    if (valores.precioVenta && Number(valores.precioVenta) <= 0) faltan.precioVenta = 'Debe ser mayor a 0'
    setErrores(faltan)
    if (Object.keys(faltan).length) {
      toast.error('Revisa los campos marcados')
      return
    }
    const { activo, imagen, ...resto } = valores
    const datos = {
      ...resto,
      estado: activo ? 'ACTIVO' : 'INACTIVO',
      precioCompra: resto.precioCompra === '' ? null : resto.precioCompra,
      garantiaMeses: Number(resto.garantiaMeses) || 0,
      fechaLanzamiento: resto.esPreventa && resto.fechaLanzamiento ? resto.fechaLanzamiento : null,
      especificaciones: especificaciones.filter((s) => s.nombre.trim() && s.valor.trim()).map(({ nombre, valor }) => ({ nombre: nombre.trim(), valor: valor.trim() })),
    }
    try {
      if (producto) {
        await actualizar({ variables: { id: producto.id, datos, imagen, quitarImagen: false } })
        setValores((v) => ({ ...v, imagen: null }))
        toast.success('Producto guardado')
        alGuardar()
      } else {
        const { data } = await crear({ variables: { datos, imagen } })
        toast.success('Producto creado', { description: 'Ahora agrega sus fotos y su modelo 3D.' })
        navigate(`/panel/productos/${data.crearProducto.id}?pestana=imagenes`, { replace: true })
      }
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-6">
      <Seccion titulo="Datos generales">
        <FormularioCampos
          campos={campos}
          valores={valores}
          errores={errores}
          alCambiar={(nombre, valor) => { setValores((v) => ({ ...v, [nombre]: valor })); setErrores((er) => ({ ...er, [nombre]: undefined })) }}
          archivosActuales={{ imagen: producto?.imagenUrl }}
        />
      </Seccion>

      <Seccion
        titulo="Especificaciones técnicas"
        retraso={0.1}
        acciones={<Boton type="button" variante="contorno" tamano="sm" onClick={() => setEspecificaciones((l) => [...l, conClave({ nombre: '', valor: '' })])}><Plus className="size-4" /> Agregar</Boton>}
      >
        {especificaciones.length === 0 && <p className="py-4 text-center text-sm text-texto-tenue">Sin especificaciones. Agrega procesador, memoria, pantalla… (se muestran en la ficha del producto).</p>}
        <Reorder.Group axis="y" values={especificaciones} onReorder={setEspecificaciones} className="space-y-2">
          <AnimatePresence initial={false}>
            {especificaciones.map((item) => (
              <FilaEspecificacion
                key={item.clave}
                item={item}
                alCambiar={(nuevo) => setEspecificaciones((l) => l.map((s) => (s.clave === item.clave ? nuevo : s)))}
                alQuitar={() => setEspecificaciones((l) => l.filter((s) => s.clave !== item.clave))}
              />
            ))}
          </AnimatePresence>
        </Reorder.Group>
      </Seccion>

      {puedeGuardar && (
        <div className="sticky bottom-0 z-10 -mx-4 flex justify-end border-t border-white/5 bg-negro-950/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <Boton type="submit" cargando={creando || actualizando}><Save className="size-4" /> {producto ? 'Guardar cambios' : 'Crear producto'}</Boton>
        </div>
      )}
    </form>
  )
}
