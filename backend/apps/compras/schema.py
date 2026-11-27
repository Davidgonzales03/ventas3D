from datetime import date, datetime
from decimal import Decimal

import strawberry
import strawberry_django
from django.db.models import Q
from strawberry_django.pagination import OffsetPaginated

from apps.core.enums import EstadoMovimientoEnum
from apps.core.graphql import con_permiso, datos_de_input, usuario_actual

from . import services
from .models import NotaCompra, Proveedor
from .types import NotaCompraType, ProveedorType


# ---------------------------------------------------------------- Inputs

@strawberry.input
class ProveedorInput:
    empresa: str
    contacto: str = ''
    nit: str | None = None
    telefono: str = ''
    correo: str = ''
    direccion: str = ''
    activo: bool = True


@strawberry.input
class ActualizarProveedorInput:
    empresa: str | None = strawberry.UNSET
    contacto: str | None = strawberry.UNSET
    nit: str | None = strawberry.UNSET
    telefono: str | None = strawberry.UNSET
    correo: str | None = strawberry.UNSET
    direccion: str | None = strawberry.UNSET
    activo: bool | None = strawberry.UNSET


@strawberry.input
class LineaCompraInput:
    producto_id: strawberry.ID
    almacen_id: strawberry.ID
    cantidad: int
    precio_unitario: Decimal


@strawberry.input
class CompraInput:
    proveedor_id: strawberry.ID
    detalles: list[LineaCompraInput]
    observacion: str = ''
    fecha: datetime | None = strawberry.field(default=None, description='Por defecto, ahora')
    actualizar_precio_compra: bool = strawberry.field(
        default=True, description='Guarda el precio unitario como último costo del producto'
    )


@strawberry.input
class FiltroCompra:
    desde: date | None = None
    hasta: date | None = None
    estado: EstadoMovimientoEnum | None = None
    proveedor_id: strawberry.ID | None = None
    producto_id: strawberry.ID | None = None


# ---------------------------------------------------------------- Queries

@strawberry.type
class Query:
    @strawberry_django.field(extensions=con_permiso('compras.view_proveedor'))
    def proveedores(self, busqueda: str | None = None, incluir_inactivos: bool = False) -> list[ProveedorType]:
        qs = Proveedor.objects.all()
        if not incluir_inactivos:
            qs = qs.filter(activo=True)
        if busqueda:
            qs = qs.filter(
                Q(empresa__icontains=busqueda) | Q(nit__icontains=busqueda) | Q(contacto__icontains=busqueda)
            )
        return qs

    @strawberry_django.field(extensions=con_permiso('compras.view_proveedor'))
    def proveedor(self, id: strawberry.ID) -> ProveedorType | None:
        return Proveedor.objects.filter(pk=id).first()

    @strawberry_django.offset_paginated(OffsetPaginated[NotaCompraType], extensions=con_permiso('compras.view_notacompra'))
    def compras(self, filtro: FiltroCompra | None = None):
        qs = NotaCompra.objects.all()
        if filtro is not None:
            if filtro.desde:
                qs = qs.filter(fecha__date__gte=filtro.desde)
            if filtro.hasta:
                qs = qs.filter(fecha__date__lte=filtro.hasta)
            if filtro.estado:
                qs = qs.filter(estado=filtro.estado.value)
            if filtro.proveedor_id:
                qs = qs.filter(proveedor_id=filtro.proveedor_id)
            if filtro.producto_id:
                qs = qs.filter(detalles__control__producto_id=filtro.producto_id).distinct()
        return qs.order_by('-fecha', '-id')

    @strawberry_django.field(extensions=con_permiso('compras.view_notacompra'))
    def compra(self, id: strawberry.ID) -> NotaCompraType | None:
        return NotaCompra.objects.filter(pk=id).first()


# ---------------------------------------------------------------- Mutations

@strawberry.type
class Mutation:
    @strawberry_django.mutation(extensions=con_permiso('compras.add_proveedor'))
    def crear_proveedor(self, datos: ProveedorInput) -> ProveedorType:
        return services.crear_proveedor(datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('compras.change_proveedor'))
    def actualizar_proveedor(self, id: strawberry.ID, datos: ActualizarProveedorInput) -> ProveedorType:
        return services.actualizar_proveedor(id, datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('compras.delete_proveedor'))
    def eliminar_proveedor(self, id: strawberry.ID) -> bool:
        services.eliminar_proveedor(id)
        return True

    @strawberry_django.mutation(
        extensions=con_permiso('compras.add_notacompra'),
        description='Registra una compra a proveedor y suma el stock en los almacenes indicados',
    )
    def crear_compra(self, info: strawberry.Info, datos: CompraInput) -> NotaCompraType:
        return services.crear_compra(usuario_actual(info), datos_de_input(datos))

    @strawberry_django.mutation(
        extensions=con_permiso('compras.change_notacompra'),
        description='Edita la observación (productos y montos no se editan: se anula y se registra otra)',
    )
    def actualizar_compra(self, id: strawberry.ID, observacion: str) -> NotaCompraType:
        return services.actualizar_compra(id, observacion)

    @strawberry_django.mutation(extensions=con_permiso('compras.anular_compra'), description='Anula y descuenta el stock')
    def anular_compra(self, info: strawberry.Info, id: strawberry.ID, motivo: str) -> NotaCompraType:
        return services.anular_compra(usuario_actual(info), id, motivo)
