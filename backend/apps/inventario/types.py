from datetime import datetime
from decimal import Decimal

import strawberry_django
from django.db.models import Count
from strawberry import auto

from apps.catalogo.types import ProductoType
from apps.core.enums import EstadoMovimientoEnum
from apps.core.types import UsuarioResumen, resumen_usuario

from .models import Almacen, ControlProducto, DetalleEgreso, DetalleIngreso, Egreso, Ingreso

@strawberry_django.type(Almacen, name='Almacen')
class AlmacenType:
    id: auto
    nombre: auto
    ubicacion: auto
    latitud: Decimal | None
    longitud: Decimal | None
    es_tienda: auto
    activo: auto

    cantidad_productos: int = strawberry_django.field(
        annotate=Count('controles'), description='Cantidad de productos registrados en el almacén'
    )


@strawberry_django.type(ControlProducto, name='ControlProducto')
class ControlProductoType:
    id: auto
    producto: ProductoType
    almacen: AlmacenType
    stock_actual: auto
    stock_minimo: auto
    fecha_actualizacion: datetime

    @strawberry_django.field(only=['stock_actual', 'stock_minimo'], description='stockActual <= stockMinimo')
    def stock_bajo(self) -> bool:
        return self.stock_bajo


@strawberry_django.type(DetalleIngreso, name='DetalleIngreso')
class DetalleIngresoType:
    id: auto
    control: ControlProductoType
    cantidad: auto


@strawberry_django.type(DetalleEgreso, name='DetalleEgreso')
class DetalleEgresoType:
    id: auto
    control: ControlProductoType
    cantidad: auto


@strawberry_django.interface(Ingreso, name='Movimiento')
class MovimientoInterface:
    """Campos comunes de los movimientos de almacén (ingreso y egreso)."""

    @classmethod
    def is_type_of(cls, obj, info):
        # Sin esto, strawberry-django ataría la interfaz solo al modelo Ingreso
        return isinstance(obj, (Ingreso, Egreso))

    id: auto
    fecha: datetime
    motivo: auto
    observacion: auto
    estado: EstadoMovimientoEnum
    fecha_anulacion: datetime | None
    motivo_anulacion: auto
    creado_en: datetime

    @strawberry_django.field(select_related=['usuario'])
    def usuario(self) -> UsuarioResumen:
        return resumen_usuario(self.usuario)

    @strawberry_django.field(select_related=['anulado_por'])
    def anulado_por(self) -> UsuarioResumen | None:
        return resumen_usuario(self.anulado_por)

    @strawberry_django.field(prefetch_related=['detalles'])
    def total_unidades(self) -> int:
        return sum(d.cantidad for d in self.detalles.all())


@strawberry_django.type(Ingreso, name='Ingreso')
class IngresoType(MovimientoInterface):
    detalles: list[DetalleIngresoType]


@strawberry_django.type(Egreso, name='Egreso')
class EgresoType(MovimientoInterface):
    detalles: list[DetalleEgresoType]
