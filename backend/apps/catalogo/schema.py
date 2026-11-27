from datetime import date
from decimal import Decimal
from enum import Enum

import strawberry
import strawberry_django
from django.core.exceptions import PermissionDenied
from django.db.models import Q
from strawberry.file_uploads import Upload
from strawberry_django.pagination import OffsetPaginated

from apps.core.graphql import MENSAJE_SIN_PERMISO, con_permiso, datos_de_input, usuario_actual

from . import services
from .models import Categoria, Marca, Producto, UnidadMedida
from .types import (
    CategoriaType,
    EntornoVisorEnum,
    EstadoProductoEnum,
    MarcaType,
    Modelo3DType,
    ProductoImagenType,
    ProductoType,
    UnidadMedidaType,
)


def _exigir_permiso(info, permiso):
    if not usuario_actual(info).has_perm(permiso):
        raise PermissionDenied(MENSAJE_SIN_PERMISO)


# ---------------------------------------------------------------- Inputs

@strawberry.input
class CategoriaInput:
    nombre: str
    descripcion: str = ''
    activo: bool = True


@strawberry.input
class ActualizarCategoriaInput:
    nombre: str | None = strawberry.UNSET
    descripcion: str | None = strawberry.UNSET
    activo: bool | None = strawberry.UNSET


@strawberry.input
class MarcaInput:
    nombre: str
    origen: str = ''
    web: str = ''
    activo: bool = True


@strawberry.input
class ActualizarMarcaInput:
    nombre: str | None = strawberry.UNSET
    origen: str | None = strawberry.UNSET
    web: str | None = strawberry.UNSET
    activo: bool | None = strawberry.UNSET


@strawberry.input
class UnidadMedidaInput:
    nombre: str
    abreviatura: str
    activo: bool = True


@strawberry.input
class ActualizarUnidadMedidaInput:
    nombre: str | None = strawberry.UNSET
    abreviatura: str | None = strawberry.UNSET
    activo: bool | None = strawberry.UNSET


@strawberry.input
class EspecificacionInput:
    nombre: str
    valor: str


@strawberry.input
class ProductoInput:
    codigo: str
    nombre: str
    precio_venta: Decimal
    categoria_id: strawberry.ID
    marca_id: strawberry.ID
    unidad_medida_id: strawberry.ID
    modelo: str = ''
    descripcion: str = ''
    especificaciones: list[EspecificacionInput] = strawberry.field(default_factory=list)
    garantia_meses: int = 0
    estado: EstadoProductoEnum = Producto.Estado.ACTIVO
    precio_compra: Decimal | None = None
    destacado: bool = False
    es_preventa: bool = False
    fecha_lanzamiento: date | None = None


@strawberry.input
class ActualizarProductoInput:
    codigo: str | None = strawberry.UNSET
    nombre: str | None = strawberry.UNSET
    precio_venta: Decimal | None = strawberry.UNSET
    categoria_id: strawberry.ID | None = strawberry.UNSET
    marca_id: strawberry.ID | None = strawberry.UNSET
    unidad_medida_id: strawberry.ID | None = strawberry.UNSET
    modelo: str | None = strawberry.UNSET
    descripcion: str | None = strawberry.UNSET
    especificaciones: list[EspecificacionInput] | None = strawberry.UNSET
    garantia_meses: int | None = strawberry.UNSET
    estado: EstadoProductoEnum | None = strawberry.UNSET
    precio_compra: Decimal | None = strawberry.UNSET
    destacado: bool | None = strawberry.UNSET
    es_preventa: bool | None = strawberry.UNSET
    fecha_lanzamiento: date | None = strawberry.UNSET


@strawberry.input
class Modelo3DInput:
    escala: Decimal | None = strawberry.UNSET
    auto_rotar: bool | None = strawberry.UNSET
    velocidad_rotacion: Decimal | None = strawberry.UNSET
    entorno: EntornoVisorEnum | None = strawberry.UNSET
    color_fondo: str | None = strawberry.UNSET
    intensidad_luz: Decimal | None = strawberry.UNSET
    autor: str | None = strawberry.UNSET
    licencia: str | None = strawberry.UNSET
    fuente_url: str | None = strawberry.UNSET
    activo: bool | None = strawberry.UNSET


@strawberry.input
class ActualizarImagenProductoInput:
    texto_alternativo: str | None = strawberry.UNSET
    orden: int | None = strawberry.UNSET


@strawberry.enum
class OrdenProducto(Enum):
    RECIENTES = 'RECIENTES'
    NOMBRE = 'NOMBRE'
    PRECIO_MENOR = 'PRECIO_MENOR'
    PRECIO_MAYOR = 'PRECIO_MAYOR'
    DESTACADOS = 'DESTACADOS'


ORDEN_PRODUCTO = {
    OrdenProducto.RECIENTES: ['-creado_en'],
    OrdenProducto.NOMBRE: ['nombre'],
    OrdenProducto.PRECIO_MENOR: ['precio_venta', 'nombre'],
    OrdenProducto.PRECIO_MAYOR: ['-precio_venta', 'nombre'],
    OrdenProducto.DESTACADOS: ['-destacado', '-creado_en'],
}


@strawberry.input
class FiltroProducto:
    busqueda: str | None = None
    categoria_id: strawberry.ID | None = None
    categoria_slug: str | None = None
    marca_ids: list[strawberry.ID] | None = None
    precio_min: Decimal | None = None
    precio_max: Decimal | None = None
    destacado: bool | None = None
    es_preventa: bool | None = None
    con_modelo3d: bool | None = None
    solo_disponibles: bool = False
    estado: EstadoProductoEnum | None = None


def _filtrar_productos(qs, f):
    if f.busqueda:
        termino = f.busqueda.strip()
        qs = qs.filter(
            Q(nombre__icontains=termino)
            | Q(codigo__icontains=termino)
            | Q(modelo__icontains=termino)
            | Q(marca__nombre__icontains=termino)
            | Q(categoria__nombre__icontains=termino)
        )
    if f.categoria_id:
        qs = qs.filter(categoria_id=f.categoria_id)
    if f.categoria_slug:
        qs = qs.filter(categoria__slug=f.categoria_slug)
    if f.marca_ids:
        qs = qs.filter(marca_id__in=f.marca_ids)
    if f.precio_min is not None:
        qs = qs.filter(precio_venta__gte=f.precio_min)
    if f.precio_max is not None:
        qs = qs.filter(precio_venta__lte=f.precio_max)
    if f.destacado is not None:
        qs = qs.filter(destacado=f.destacado)
    if f.es_preventa is not None:
        qs = qs.filter(es_preventa=f.es_preventa)
    if f.con_modelo3d is not None:
        con_3d = Q(modelo3d__isnull=False, modelo3d__activo=True)
        qs = qs.filter(con_3d) if f.con_modelo3d else qs.exclude(con_3d)
    if f.solo_disponibles:
        qs = qs.filter(Q(stock_total_calc__gt=0) | Q(es_preventa=True))
    if f.estado is not None:
        qs = qs.filter(estado=f.estado.value)
    return qs


# ---------------------------------------------------------------- Queries

@strawberry.type
class Query:
    @strawberry_django.field(description='Categorías activas (el personal con permiso puede incluir las inactivas)')
    def categorias(self, info: strawberry.Info, incluir_inactivas: bool = False) -> list[CategoriaType]:
        qs = Categoria.objects.all()
        if incluir_inactivas:
            _exigir_permiso(info, 'catalogo.view_categoria')
        else:
            qs = qs.filter(activo=True)
        return services.con_conteo_de_productos(qs)

    @strawberry_django.field
    def categoria(
        self, info: strawberry.Info, id: strawberry.ID | None = None, slug: str | None = None
    ) -> CategoriaType | None:
        qs = Categoria.objects.all()
        if not usuario_actual(info).has_perm('catalogo.view_categoria'):
            qs = qs.filter(activo=True)
        return qs.filter(Q(pk=id) if id else Q(slug=slug)).first() if (id or slug) else None

    @strawberry_django.field
    def marcas(self, info: strawberry.Info, incluir_inactivas: bool = False) -> list[MarcaType]:
        qs = Marca.objects.all()
        if incluir_inactivas:
            _exigir_permiso(info, 'catalogo.view_marca')
        else:
            qs = qs.filter(activo=True)
        return services.con_conteo_de_productos(qs)

    @strawberry_django.field(extensions=con_permiso('catalogo.view_unidadmedida'))
    def unidades_medida(self, incluir_inactivas: bool = False) -> list[UnidadMedidaType]:
        qs = UnidadMedida.objects.all()
        return qs if incluir_inactivas else qs.filter(activo=True)

    @strawberry_django.offset_paginated(
        OffsetPaginated[ProductoType],
        description='Catálogo paginado. Público: solo productos activos de categorías activas.',
    )
    def productos(
        self,
        info: strawberry.Info,
        filtro: FiltroProducto | None = None,
        orden: OrdenProducto = OrdenProducto.RECIENTES,
        incluir_inactivos: bool = False,
    ):
        if incluir_inactivos:
            _exigir_permiso(info, 'catalogo.view_producto')
        qs = services.productos_visibles(incluir_inactivos)
        if filtro is not None:
            if filtro.estado is not None and not incluir_inactivos:
                _exigir_permiso(info, 'catalogo.view_producto')
            qs = _filtrar_productos(qs, filtro)
        return qs.order_by(*ORDEN_PRODUCTO[orden])

    @strawberry_django.field(description='Detalle de un producto por id o por slug')
    def producto(
        self, info: strawberry.Info, id: strawberry.ID | None = None, slug: str | None = None
    ) -> ProductoType | None:
        if not id and not slug:
            return None
        qs = services.productos_visibles(usuario_actual(info).has_perm('catalogo.view_producto'))
        return qs.filter(Q(pk=id) if id else Q(slug=slug)).first()


# ---------------------------------------------------------------- Mutations

@strawberry.type
class Mutation:
    # Categoría
    @strawberry_django.mutation(extensions=con_permiso('catalogo.add_categoria'))
    def crear_categoria(self, datos: CategoriaInput) -> CategoriaType:
        return services.crear_categoria(datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('catalogo.change_categoria'))
    def actualizar_categoria(self, id: strawberry.ID, datos: ActualizarCategoriaInput) -> CategoriaType:
        return services.actualizar_categoria(id, datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('catalogo.delete_categoria'))
    def eliminar_categoria(self, id: strawberry.ID) -> bool:
        services.eliminar_categoria(id)
        return True

    # Marca
    @strawberry_django.mutation(extensions=con_permiso('catalogo.add_marca'))
    def crear_marca(self, datos: MarcaInput, logo: Upload | None = None) -> MarcaType:
        return services.crear_marca(datos_de_input(datos), logo)

    @strawberry_django.mutation(extensions=con_permiso('catalogo.change_marca'))
    def actualizar_marca(
        self, id: strawberry.ID, datos: ActualizarMarcaInput, logo: Upload | None = None, quitar_logo: bool = False
    ) -> MarcaType:
        return services.actualizar_marca(id, datos_de_input(datos), logo, quitar_logo)

    @strawberry_django.mutation(extensions=con_permiso('catalogo.delete_marca'))
    def eliminar_marca(self, id: strawberry.ID) -> bool:
        services.eliminar_marca(id)
        return True

    # Unidad de medida
    @strawberry_django.mutation(extensions=con_permiso('catalogo.add_unidadmedida'))
    def crear_unidad_medida(self, datos: UnidadMedidaInput) -> UnidadMedidaType:
        return services.crear_unidad_medida(datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('catalogo.change_unidadmedida'))
    def actualizar_unidad_medida(self, id: strawberry.ID, datos: ActualizarUnidadMedidaInput) -> UnidadMedidaType:
        return services.actualizar_unidad_medida(id, datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('catalogo.delete_unidadmedida'))
    def eliminar_unidad_medida(self, id: strawberry.ID) -> bool:
        services.eliminar_unidad_medida(id)
        return True

    # Producto
    @strawberry_django.mutation(extensions=con_permiso('catalogo.add_producto'))
    def crear_producto(self, datos: ProductoInput, imagen: Upload | None = None) -> ProductoType:
        return services.crear_producto(datos_de_input(datos), imagen)

    @strawberry_django.mutation(extensions=con_permiso('catalogo.change_producto'))
    def actualizar_producto(
        self,
        id: strawberry.ID,
        datos: ActualizarProductoInput,
        imagen: Upload | None = None,
        quitar_imagen: bool = False,
    ) -> ProductoType:
        return services.actualizar_producto(id, datos_de_input(datos), imagen, quitar_imagen)

    @strawberry_django.mutation(extensions=con_permiso('catalogo.delete_producto'))
    def eliminar_producto(self, id: strawberry.ID) -> bool:
        services.eliminar_producto(id)
        return True

    # Galería
    @strawberry_django.mutation(extensions=con_permiso('catalogo.add_productoimagen'))
    def agregar_imagen_producto(
        self, producto_id: strawberry.ID, imagen: Upload, texto_alternativo: str = '', orden: int | None = None
    ) -> ProductoImagenType:
        return services.agregar_imagen_producto(producto_id, imagen, texto_alternativo, orden)

    @strawberry_django.mutation(extensions=con_permiso('catalogo.change_productoimagen'))
    def actualizar_imagen_producto(self, id: strawberry.ID, datos: ActualizarImagenProductoInput) -> ProductoImagenType:
        return services.actualizar_imagen_producto(id, datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('catalogo.delete_productoimagen'))
    def eliminar_imagen_producto(self, id: strawberry.ID) -> bool:
        services.eliminar_imagen_producto(id)
        return True

    # Modelo 3D
    @strawberry_django.mutation(
        extensions=con_permiso('catalogo.add_modelo3d', 'catalogo.change_modelo3d'),
        description='Crea o actualiza el modelo 3D de un producto. Al crearlo, archivoGlb es obligatorio.',
    )
    def guardar_modelo3d(
        self,
        info: strawberry.Info,
        producto_id: strawberry.ID,
        datos: Modelo3DInput | None = None,
        archivo_glb: Upload | None = None,
        poster: Upload | None = None,
        quitar_poster: bool = False,
    ) -> Modelo3DType:
        return services.guardar_modelo3d(
            usuario_actual(info),
            producto_id,
            datos_de_input(datos) if datos else {},
            archivo_glb,
            poster,
            quitar_poster,
        )

    @strawberry_django.mutation(extensions=con_permiso('catalogo.delete_modelo3d'))
    def eliminar_modelo3d(self, producto_id: strawberry.ID) -> bool:
        services.eliminar_modelo3d(producto_id)
        return True
