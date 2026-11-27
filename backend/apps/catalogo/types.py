from datetime import date, datetime
from decimal import Decimal

import strawberry
import strawberry_django
from strawberry import auto
from strawberry_django.permissions import HasPerm

from apps.core.archivos import url_absoluta

from . import services
from .models import Categoria, Marca, Modelo3D, Producto, ProductoImagen, UnidadMedida

EstadoProductoEnum = strawberry.enum(Producto.Estado, name='EstadoProducto')
EntornoVisorEnum = strawberry.enum(Modelo3D.Entorno, name='EntornoVisor')


def _puede_ver_inactivos(info):
    return info.context.request.user.has_perm('catalogo.view_producto')


@strawberry.type
class Especificacion:
    nombre: str
    valor: str


@strawberry_django.type(Categoria, name='Categoria')
class CategoriaType:
    id: auto
    nombre: auto
    slug: auto
    descripcion: auto
    activo: auto

    @strawberry_django.field(description='Cantidad de productos activos de la categoría')
    def cantidad_productos(self) -> int:
        valor = getattr(self, 'productos_activos_calc', None)
        if valor is None:
            valor = self.productos.filter(estado=Producto.Estado.ACTIVO).count()
        return valor


@strawberry_django.type(Marca, name='Marca')
class MarcaType:
    id: auto
    nombre: auto
    origen: auto
    web: auto
    activo: auto

    @strawberry_django.field(only=['logo'])
    def logo_url(self, info: strawberry.Info) -> str | None:
        return url_absoluta(info, self.logo)

    @strawberry_django.field(description='Cantidad de productos activos de la marca')
    def cantidad_productos(self) -> int:
        valor = getattr(self, 'productos_activos_calc', None)
        if valor is None:
            valor = self.productos.filter(estado=Producto.Estado.ACTIVO).count()
        return valor


@strawberry_django.type(UnidadMedida, name='UnidadMedida')
class UnidadMedidaType:
    id: auto
    nombre: auto
    abreviatura: auto
    activo: auto


@strawberry_django.type(ProductoImagen, name='ProductoImagen')
class ProductoImagenType:
    id: auto
    texto_alternativo: auto
    orden: auto

    @strawberry_django.field(only=['imagen'])
    def url(self, info: strawberry.Info) -> str:
        return url_absoluta(info, self.imagen)


@strawberry_django.type(Modelo3D, name='Modelo3D')
class Modelo3DType:
    id: auto
    peso_bytes: auto
    escala: Decimal
    auto_rotar: auto
    velocidad_rotacion: Decimal
    entorno: EntornoVisorEnum
    color_fondo: auto
    intensidad_luz: Decimal
    autor: auto
    licencia: auto
    fuente_url: auto
    activo: auto
    actualizado_en: auto

    @strawberry_django.field(only=['archivo_glb'])
    def archivo_url(self, info: strawberry.Info) -> str:
        return url_absoluta(info, self.archivo_glb)

    @strawberry_django.field(only=['poster'])
    def poster_url(self, info: strawberry.Info) -> str | None:
        return url_absoluta(info, self.poster)


@strawberry_django.type(Producto, name='Producto')
class ProductoType:
    id: auto
    codigo: auto
    nombre: auto
    slug: auto
    modelo: auto
    descripcion: auto
    garantia_meses: auto
    estado: EstadoProductoEnum
    precio_venta: Decimal
    # Solo el personal con permiso ve el costo; para la tienda es null
    precio_compra: Decimal | None = strawberry_django.field(extensions=[HasPerm('catalogo.view_producto')])
    destacado: auto
    es_preventa: auto
    fecha_lanzamiento: date | None
    categoria: CategoriaType
    marca: MarcaType
    unidad_medida: UnidadMedidaType
    imagenes: list[ProductoImagenType]
    creado_en: datetime
    actualizado_en: datetime

    @strawberry_django.field(only=['especificaciones'])
    def especificaciones(self) -> list[Especificacion]:
        return [Especificacion(nombre=e['nombre'], valor=e['valor']) for e in self.especificaciones or []]

    @strawberry_django.field(only=['imagen'])
    def imagen_url(self, info: strawberry.Info) -> str | None:
        return url_absoluta(info, self.imagen)

    @strawberry_django.field(select_related=['modelo3d'])
    def modelo3d(self, info: strawberry.Info) -> Modelo3DType | None:
        try:
            modelo = self.modelo3d
        except Modelo3D.DoesNotExist:
            return None
        if not modelo.activo and not _puede_ver_inactivos(info):
            return None
        return modelo

    @strawberry_django.field(description='Unidades disponibles sumando los almacenes activos')
    def stock_total(self) -> int:
        return services.stock_total(self)

    @strawberry_django.field(only=['es_preventa'])
    def disponible(self) -> bool:
        return self.es_preventa or services.stock_total(self) > 0
