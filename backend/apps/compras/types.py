from datetime import datetime
from decimal import Decimal

import strawberry_django
from django.db.models import Count, Q
from strawberry import auto

from apps.core.choices import EstadoMovimiento
from apps.core.enums import EstadoMovimientoEnum
from apps.core.types import UsuarioResumen, resumen_usuario
from apps.inventario.types import ControlProductoType

from .models import DetalleCompra, NotaCompra, Proveedor


@strawberry_django.type(Proveedor, name='Proveedor')
class ProveedorType:
    id: auto
    empresa: auto
    contacto: auto
    nit: auto
    telefono: auto
    correo: auto
    direccion: auto
    activo: auto
    creado_en: datetime

    cantidad_compras: int = strawberry_django.field(
        annotate=Count('compras', filter=~Q(compras__estado=EstadoMovimiento.ANULADO)),
        description='Cantidad de compras registradas (sin anuladas)',
    )


@strawberry_django.type(DetalleCompra, name='DetalleCompra')
class DetalleCompraType:
    id: auto
    control: ControlProductoType
    cantidad: auto
    precio_unitario: Decimal

    @strawberry_django.field(only=['cantidad', 'precio_unitario'])
    def subtotal(self) -> Decimal:
        return self.subtotal


@strawberry_django.type(NotaCompra, name='NotaCompra')
class NotaCompraType:
    id: auto
    fecha: datetime
    total: Decimal
    estado: EstadoMovimientoEnum
    observacion: auto
    proveedor: ProveedorType
    detalles: list[DetalleCompraType]
    fecha_anulacion: datetime | None
    motivo_anulacion: auto
    creado_en: datetime

    @strawberry_django.field(only=['id'], description='Código legible, p. ej. C-000012')
    def codigo(self) -> str:
        return f'C-{self.pk:06d}'

    @strawberry_django.field(select_related=['usuario'])
    def usuario(self) -> UsuarioResumen:
        return resumen_usuario(self.usuario)

    @strawberry_django.field(select_related=['anulado_por'])
    def anulado_por(self) -> UsuarioResumen | None:
        return resumen_usuario(self.anulado_por)

    @strawberry_django.field(prefetch_related=['detalles'])
    def total_unidades(self) -> int:
        return sum(d.cantidad for d in self.detalles.all())
