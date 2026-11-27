from django.db import transaction
from django.db.models import Count, Q, ProtectedError, Sum, Value
from django.db.models.functions import Coalesce

from apps.core.archivos import borrar_al_confirmar, reemplazar_archivo, validar_glb, validar_imagen
from apps.core.errors import ErrorNegocio, validar_modelo

from .models import Categoria, Marca, Modelo3D, Producto, ProductoImagen, UnidadMedida

MAX_IMAGENES_GALERIA = 10


def _aplicar(instancia, datos, campos):
    for campo in campos:
        if campo in datos:
            valor = datos[campo]
            setattr(instancia, campo, valor.strip() if isinstance(valor, str) else valor)
    return instancia


def _obtener(modelo, pk, nombre):
    instancia = modelo.objects.filter(pk=pk).first()
    if instancia is None:
        raise ErrorNegocio(f'{nombre} no existe.')
    return instancia


def _eliminar(instancia, descripcion):
    try:
        instancia.delete()
    except ProtectedError:
        raise ErrorNegocio(
            f'No se puede eliminar {descripcion} porque tiene registros asociados. Puedes desactivar el registro en su lugar.'
        )


# ---------------------------------------------------------------- Visibilidad en la tienda

def productos_con_stock(qs=None):
    """Anota stock_total: suma del stock en almacenes activos."""
    qs = Producto.objects.all() if qs is None else qs
    return qs.annotate(
        stock_total_calc=Coalesce(
            Sum('controles__stock_actual', filter=Q(controles__almacen__activo=True)), Value(0)
        )
    )


def productos_visibles(incluir_inactivos=False):
    """Productos que ve la tienda: activos y de una categoría activa. El personal puede pedir todos."""
    qs = Producto.objects.all()
    if not incluir_inactivos:
        qs = qs.filter(estado=Producto.Estado.ACTIVO, categoria__activo=True)
    return productos_con_stock(qs)


def stock_total(producto):
    valor = getattr(producto, 'stock_total_calc', None)
    if valor is None:
        valor = producto.controles.filter(almacen__activo=True).aggregate(t=Sum('stock_actual'))['t'] or 0
    return valor


def con_conteo_de_productos(qs):
    """Categorías o marcas con la cantidad de productos activos precalculada (una sola consulta)."""
    return qs.annotate(
        productos_activos_calc=Count('productos', filter=Q(productos__estado=Producto.Estado.ACTIVO))
    )


# ---------------------------------------------------------------- Categoría

CAMPOS_CATEGORIA = ('nombre', 'descripcion', 'activo')


@transaction.atomic
def crear_categoria(datos):
    categoria = _aplicar(Categoria(), datos, CAMPOS_CATEGORIA)
    validar_modelo(categoria, exclude=['slug'])
    categoria.save()
    return categoria


@transaction.atomic
def actualizar_categoria(categoria_id, datos):
    categoria = _aplicar(_obtener(Categoria, categoria_id, 'La categoría'), datos, CAMPOS_CATEGORIA)
    validar_modelo(categoria)
    categoria.save()
    return categoria


@transaction.atomic
def eliminar_categoria(categoria_id):
    categoria = _obtener(Categoria, categoria_id, 'La categoría')
    _eliminar(categoria, f'la categoría "{categoria.nombre}"')


# ---------------------------------------------------------------- Marca

CAMPOS_MARCA = ('nombre', 'origen', 'web', 'activo')


def _logo(marca, logo, quitar_logo):
    if logo is not None:
        validar_imagen(logo, 'El logo')
        return reemplazar_archivo(marca, 'logo', logo)
    if quitar_logo and marca.logo:
        return reemplazar_archivo(marca, 'logo', None)
    return None


@transaction.atomic
def crear_marca(datos, logo=None):
    marca = _aplicar(Marca(), datos, CAMPOS_MARCA)
    _logo(marca, logo, False)
    validar_modelo(marca)
    marca.save()
    return marca


@transaction.atomic
def actualizar_marca(marca_id, datos, logo=None, quitar_logo=False):
    marca = _aplicar(_obtener(Marca, marca_id, 'La marca'), datos, CAMPOS_MARCA)
    anterior = _logo(marca, logo, quitar_logo)
    validar_modelo(marca)
    marca.save()
    borrar_al_confirmar(anterior)
    return marca


@transaction.atomic
def eliminar_marca(marca_id):
    marca = _obtener(Marca, marca_id, 'La marca')
    logo = marca.logo.name if marca.logo else None
    _eliminar(marca, f'la marca "{marca.nombre}"')
    borrar_al_confirmar(logo)


# ---------------------------------------------------------------- Unidad de medida

CAMPOS_UNIDAD = ('nombre', 'abreviatura', 'activo')


@transaction.atomic
def crear_unidad_medida(datos):
    unidad = _aplicar(UnidadMedida(), datos, CAMPOS_UNIDAD)
    validar_modelo(unidad)
    unidad.save()
    return unidad


@transaction.atomic
def actualizar_unidad_medida(unidad_id, datos):
    unidad = _aplicar(_obtener(UnidadMedida, unidad_id, 'La unidad de medida'), datos, CAMPOS_UNIDAD)
    validar_modelo(unidad)
    unidad.save()
    return unidad


@transaction.atomic
def eliminar_unidad_medida(unidad_id):
    unidad = _obtener(UnidadMedida, unidad_id, 'La unidad de medida')
    _eliminar(unidad, f'la unidad "{unidad.nombre}"')


# ---------------------------------------------------------------- Producto

CAMPOS_PRODUCTO = (
    'codigo', 'nombre', 'modelo', 'descripcion', 'garantia_meses', 'estado', 'precio_venta', 'precio_compra',
    'destacado', 'es_preventa', 'fecha_lanzamiento', 'categoria_id', 'marca_id', 'unidad_medida_id',
)


def _validar_especificaciones(especificaciones):
    limpias = []
    for item in especificaciones or []:
        nombre = (item.get('nombre') or '').strip()
        valor = (item.get('valor') or '').strip()
        if not nombre or not valor:
            raise ErrorNegocio('Cada especificación necesita nombre y valor.')
        limpias.append({'nombre': nombre, 'valor': valor})
    return limpias


def _aplicar_producto(producto, datos):
    _aplicar(producto, datos, CAMPOS_PRODUCTO)
    if 'especificaciones' in datos:
        producto.especificaciones = _validar_especificaciones(datos['especificaciones'])
    if producto.precio_compra is not None and producto.precio_venta is not None:
        if producto.precio_venta < producto.precio_compra:
            raise ErrorNegocio('El precio de venta no puede ser menor que el precio de compra.')
    return producto


@transaction.atomic
def crear_producto(datos, imagen=None):
    producto = _aplicar_producto(Producto(), datos)
    if imagen is not None:
        validar_imagen(imagen, 'La imagen principal')
        producto.imagen = imagen
    validar_modelo(producto, exclude=['slug'])
    producto.save()
    return producto


@transaction.atomic
def actualizar_producto(producto_id, datos, imagen=None, quitar_imagen=False):
    producto = _aplicar_producto(_obtener(Producto, producto_id, 'El producto'), datos)
    anterior = None
    if imagen is not None:
        validar_imagen(imagen, 'La imagen principal')
        anterior = reemplazar_archivo(producto, 'imagen', imagen)
    elif quitar_imagen and producto.imagen:
        anterior = reemplazar_archivo(producto, 'imagen', None)
    validar_modelo(producto)
    producto.save()
    borrar_al_confirmar(anterior)
    return producto


def _archivos_de_producto(producto):
    nombres = [producto.imagen.name if producto.imagen else None]
    nombres += [img.imagen.name for img in producto.imagenes.all()]
    modelo = Modelo3D.objects.filter(producto=producto).first()
    if modelo:
        nombres += [modelo.archivo_glb.name, modelo.poster.name if modelo.poster else None]
    return nombres


@transaction.atomic
def eliminar_producto(producto_id):
    producto = _obtener(Producto, producto_id, 'El producto')
    archivos = _archivos_de_producto(producto)
    _eliminar(producto, f'el producto "{producto.nombre}" (tiene stock, compras o ventas)')
    borrar_al_confirmar(*archivos)


# ---------------------------------------------------------------- Galería de imágenes

@transaction.atomic
def agregar_imagen_producto(producto_id, imagen, texto_alternativo='', orden=None):
    producto = _obtener(Producto, producto_id, 'El producto')
    if producto.imagenes.count() >= MAX_IMAGENES_GALERIA:
        raise ErrorNegocio(f'La galería admite como máximo {MAX_IMAGENES_GALERIA} imágenes.')
    validar_imagen(imagen)
    if orden is None:
        orden = producto.imagenes.count()
    registro = ProductoImagen(producto=producto, imagen=imagen, texto_alternativo=texto_alternativo.strip(), orden=orden)
    validar_modelo(registro)
    registro.save()
    return registro


@transaction.atomic
def actualizar_imagen_producto(imagen_id, datos):
    registro = _aplicar(_obtener(ProductoImagen, imagen_id, 'La imagen'), datos, ('texto_alternativo', 'orden'))
    validar_modelo(registro)
    registro.save()
    return registro


@transaction.atomic
def eliminar_imagen_producto(imagen_id):
    registro = _obtener(ProductoImagen, imagen_id, 'La imagen')
    nombre = registro.imagen.name
    registro.delete()
    borrar_al_confirmar(nombre)


# ---------------------------------------------------------------- Modelo 3D

CAMPOS_MODELO3D = (
    'escala', 'auto_rotar', 'velocidad_rotacion', 'entorno', 'color_fondo', 'intensidad_luz',
    'autor', 'licencia', 'fuente_url', 'activo',
)


@transaction.atomic
def guardar_modelo3d(actor, producto_id, datos, archivo_glb=None, poster=None, quitar_poster=False):
    """Crea el modelo 3D del producto o actualiza el existente (un producto tiene a lo sumo uno)."""
    producto = _obtener(Producto, producto_id, 'El producto')
    modelo = Modelo3D.objects.filter(producto=producto).first()
    if modelo is None:
        if not actor.has_perm('catalogo.add_modelo3d'):
            raise ErrorNegocio('No tienes permiso para agregar modelos 3D.')
        if archivo_glb is None:
            raise ErrorNegocio('Debes subir el archivo .glb del modelo 3D.')
        modelo = Modelo3D(producto=producto)
    elif not actor.has_perm('catalogo.change_modelo3d'):
        raise ErrorNegocio('No tienes permiso para editar modelos 3D.')

    anteriores = []
    if archivo_glb is not None:
        validar_glb(archivo_glb)
        anteriores.append(reemplazar_archivo(modelo, 'archivo_glb', archivo_glb))
    if poster is not None:
        validar_imagen(poster, 'El póster')
        anteriores.append(reemplazar_archivo(modelo, 'poster', poster))
    elif quitar_poster and modelo.poster:
        anteriores.append(reemplazar_archivo(modelo, 'poster', None))

    _aplicar(modelo, datos, CAMPOS_MODELO3D)
    validar_modelo(modelo)
    modelo.save()
    borrar_al_confirmar(*anteriores)
    return modelo


@transaction.atomic
def eliminar_modelo3d(producto_id):
    modelo = Modelo3D.objects.filter(producto_id=producto_id).first()
    if modelo is None:
        raise ErrorNegocio('El producto no tiene modelo 3D.')
    archivos = [modelo.archivo_glb.name, modelo.poster.name if modelo.poster else None]
    modelo.delete()
    borrar_al_confirmar(*archivos)
