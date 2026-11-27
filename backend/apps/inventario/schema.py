from datetime import date, datetime
from decimal import Decimal

import strawberry
import strawberry_django
from django.db.models import F, Q
from strawberry_django.pagination import OffsetPaginated

from apps.core.enums import EstadoMovimientoEnum
from apps.core.graphql import con_permiso, datos_de_input, usuario_actual

from . import services
from .models import Almacen, ControlProducto, Egreso, Ingreso
from .types import AlmacenType, ControlProductoType, EgresoType, IngresoType


# ---------------------------------------------------------------- Inputs

@strawberry.input
class AlmacenInput:
    nombre: str
    ubicacion: str
    latitud: Decimal | None = None
    longitud: Decimal | None = None
    es_tienda: bool = False
    activo: bool = True


@strawberry.input
class ActualizarAlmacenInput:
    nombre: str | None = strawberry.UNSET
    ubicacion: str | None = strawberry.UNSET
    latitud: Decimal | None = strawberry.UNSET
    longitud: Decimal | None = strawberry.UNSET
    es_tienda: bool | None = strawberry.UNSET
    activo: bool | None = strawberry.UNSET


@strawberry.input
class LineaMovimientoInput:
    producto_id: strawberry.ID
    almacen_id: strawberry.ID
    cantidad: int


@strawberry.input
class MovimientoInput:
    motivo: str
    detalles: list[LineaMovimientoInput]
    observacion: str = ''
    fecha: datetime | None = strawberry.field(default=None, description='Por defecto, ahora')


@strawberry.input
class ActualizarMovimientoInput:
    motivo: str | None = None
    observacion: str | None = None


@strawberry.input
class FiltroStock:
    almacen_id: strawberry.ID | None = None
    producto_id: strawberry.ID | None = None
    busqueda: str | None = None
    solo_stock_bajo: bool = False


@strawberry.input
class FiltroMovimiento:
    desde: date | None = None
    hasta: date | None = None
    estado: EstadoMovimientoEnum | None = None
    busqueda: str | None = strawberry.field(default=None, description='Busca en motivo u observación')
    producto_id: strawberry.ID | None = None
    almacen_id: strawberry.ID | None = None


def _filtrar_movimientos(qs, f):
    if f is None:
        return qs
    if f.desde:
        qs = qs.filter(fecha__date__gte=f.desde)
    if f.hasta:
        qs = qs.filter(fecha__date__lte=f.hasta)
    if f.estado:
        qs = qs.filter(estado=f.estado.value)
    if f.busqueda:
        qs = qs.filter(Q(motivo__icontains=f.busqueda) | Q(observacion__icontains=f.busqueda))
    if f.producto_id:
        qs = qs.filter(detalles__control__producto_id=f.producto_id)
    if f.almacen_id:
        qs = qs.filter(detalles__control__almacen_id=f.almacen_id)
    return qs.distinct()


# ---------------------------------------------------------------- Queries

@strawberry.type
class Query:
    @strawberry_django.field(extensions=con_permiso('inventario.view_almacen'))
    def almacenes(self, incluir_inactivos: bool = False) -> list[AlmacenType]:
        qs = Almacen.objects.all()
        return qs if incluir_inactivos else qs.filter(activo=True)

    @strawberry_django.field(extensions=con_permiso('inventario.view_almacen'))
    def almacen(self, id: strawberry.ID) -> AlmacenType | None:
        return Almacen.objects.filter(pk=id).first()

    @strawberry_django.offset_paginated(
        OffsetPaginated[ControlProductoType],
        extensions=con_permiso('inventario.view_controlproducto'),
        description='Stock por producto y almacén',
    )
    def stock(self, filtro: FiltroStock | None = None):
        qs = ControlProducto.objects.all()
        if filtro is not None:
            if filtro.almacen_id:
                qs = qs.filter(almacen_id=filtro.almacen_id)
            if filtro.producto_id:
                qs = qs.filter(producto_id=filtro.producto_id)
            if filtro.busqueda:
                qs = qs.filter(
                    Q(producto__nombre__icontains=filtro.busqueda) | Q(producto__codigo__icontains=filtro.busqueda)
                )
            if filtro.solo_stock_bajo:
                qs = qs.filter(stock_actual__lte=F('stock_minimo'))
        return qs.order_by('producto__nombre', 'almacen__nombre')

    @strawberry_django.field(
        extensions=con_permiso('inventario.view_controlproducto'),
        description='Cantidad de productos con stock en o por debajo del mínimo (almacenes activos)',
    )
    def cantidad_alertas_stock(self) -> int:
        return ControlProducto.objects.filter(stock_actual__lte=F('stock_minimo'), almacen__activo=True).count()

    @strawberry_django.offset_paginated(OffsetPaginated[IngresoType], extensions=con_permiso('inventario.view_ingreso'))
    def ingresos(self, filtro: FiltroMovimiento | None = None):
        return _filtrar_movimientos(Ingreso.objects.all(), filtro).order_by('-fecha', '-id')

    @strawberry_django.field(extensions=con_permiso('inventario.view_ingreso'))
    def ingreso(self, id: strawberry.ID) -> IngresoType | None:
        return Ingreso.objects.filter(pk=id).first()

    @strawberry_django.offset_paginated(OffsetPaginated[EgresoType], extensions=con_permiso('inventario.view_egreso'))
    def egresos(self, filtro: FiltroMovimiento | None = None):
        return _filtrar_movimientos(Egreso.objects.all(), filtro).order_by('-fecha', '-id')

    @strawberry_django.field(extensions=con_permiso('inventario.view_egreso'))
    def egreso(self, id: strawberry.ID) -> EgresoType | None:
        return Egreso.objects.filter(pk=id).first()


# ---------------------------------------------------------------- Mutations

@strawberry.type
class Mutation:
    # Almacén
    @strawberry_django.mutation(extensions=con_permiso('inventario.add_almacen'))
    def crear_almacen(self, datos: AlmacenInput) -> AlmacenType:
        return services.crear_almacen(datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('inventario.change_almacen'))
    def actualizar_almacen(self, id: strawberry.ID, datos: ActualizarAlmacenInput) -> AlmacenType:
        return services.actualizar_almacen(id, datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('inventario.delete_almacen'))
    def eliminar_almacen(self, id: strawberry.ID) -> bool:
        services.eliminar_almacen(id)
        return True

    # Control de producto (el stock solo cambia con movimientos)
    @strawberry_django.mutation(
        extensions=con_permiso('inventario.add_controlproducto'),
        description='Registra un producto en un almacén con stock 0',
    )
    def registrar_producto_en_almacen(
        self, producto_id: strawberry.ID, almacen_id: strawberry.ID, stock_minimo: int = 0
    ) -> ControlProductoType:
        return services.registrar_producto_en_almacen(producto_id, almacen_id, stock_minimo)

    @strawberry_django.mutation(extensions=con_permiso('inventario.change_controlproducto'))
    def actualizar_stock_minimo(self, id: strawberry.ID, stock_minimo: int) -> ControlProductoType:
        return services.actualizar_stock_minimo(id, stock_minimo)

    @strawberry_django.mutation(
        extensions=con_permiso('inventario.delete_controlproducto'),
        description='Quita un producto de un almacén (solo con stock 0 y sin movimientos)',
    )
    def eliminar_control_producto(self, id: strawberry.ID) -> bool:
        services.eliminar_control_producto(id)
        return True

    # Ingreso
    @strawberry_django.mutation(extensions=con_permiso('inventario.add_ingreso'), description='Registra un ingreso y suma stock')
    def crear_ingreso(self, info: strawberry.Info, datos: MovimientoInput) -> IngresoType:
        return services.crear_ingreso(usuario_actual(info), datos_de_input(datos))

    @strawberry_django.mutation(
        extensions=con_permiso('inventario.change_ingreso'),
        description='Edita motivo u observación (las cantidades no se editan: se anula y se registra otro)',
    )
    def actualizar_ingreso(self, id: strawberry.ID, datos: ActualizarMovimientoInput) -> IngresoType:
        return services.actualizar_ingreso(id, datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('inventario.anular_ingreso'), description='Anula y descuenta el stock')
    def anular_ingreso(self, info: strawberry.Info, id: strawberry.ID, motivo: str) -> IngresoType:
        return services.anular_ingreso(usuario_actual(info), id, motivo)

    # Egreso
    @strawberry_django.mutation(extensions=con_permiso('inventario.add_egreso'), description='Registra un egreso y resta stock')
    def crear_egreso(self, info: strawberry.Info, datos: MovimientoInput) -> EgresoType:
        return services.crear_egreso(usuario_actual(info), datos_de_input(datos))

    @strawberry_django.mutation(
        extensions=con_permiso('inventario.change_egreso'),
        description='Edita motivo u observación (las cantidades no se editan: se anula y se registra otro)',
    )
    def actualizar_egreso(self, id: strawberry.ID, datos: ActualizarMovimientoInput) -> EgresoType:
        return services.actualizar_egreso(id, datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('inventario.anular_egreso'), description='Anula y devuelve el stock')
    def anular_egreso(self, info: strawberry.Info, id: strawberry.ID, motivo: str) -> EgresoType:
        return services.anular_egreso(usuario_actual(info), id, motivo)
