from datetime import datetime
from decimal import Decimal

import strawberry
import strawberry_django
from strawberry import auto

from apps.core.archivos import url_absoluta
from apps.core.enums import MetodoPagoEnum
from apps.core.types import UsuarioResumen, resumen_usuario
from apps.usuarios.types import ClienteType

from .models import DeudaLibelula, IntentoCompra, Pago

EstadoPagoEnum = strawberry.enum(Pago.Estado, name='EstadoPago')
EstadoDeudaLibelulaEnum = strawberry.enum(DeudaLibelula.Estado, name='EstadoDeudaLibelula')
EstadoIntentoCompraEnum = strawberry.enum(IntentoCompra.Estado, name='EstadoIntentoCompra')


@strawberry_django.type(Pago, name='Pago')
class PagoType:
    id: auto
    fecha_pago: datetime
    fecha_verificacion: datetime | None
    monto: Decimal
    metodo: MetodoPagoEnum
    estado: EstadoPagoEnum
    referencia_bancaria: auto
    referencia_externa: auto
    observacion: auto = strawberry_django.field(description='En un rechazo, el motivo para el cliente')
    venta_id: strawberry.ID | None
    preventa_id: strawberry.ID | None

    @strawberry_django.field(only=['comprobante'])
    def comprobante_url(self, info: strawberry.Info) -> str | None:
        return url_absoluta(info, self.comprobante)

    @strawberry_django.field(select_related=['venta', 'preventa'], description='V-000123 o P-000045')
    def codigo_documento(self) -> str:
        return (self.venta or self.preventa).codigo

    @strawberry_django.field(select_related=['usuario'], description='Quien verificó, rechazó o cobró')
    def gestionado_por(self) -> UsuarioResumen | None:
        return resumen_usuario(self.usuario)


@strawberry_django.type(DeudaLibelula, name='DeudaLibelula')
class DeudaLibelulaType:
    """Cobro en la pasarela Libélula: el QR del banco para escanear y la página de pago (tarjeta, Tigo Money)."""

    id: auto
    monto: Decimal
    estado: EstadoDeudaLibelulaEnum
    url_pasarela: auto
    url_qr: auto
    forma_pago: auto
    fecha_pago: datetime | None


@strawberry.type
class LineaCompra:
    producto_id: strawberry.ID
    concepto: str
    cantidad: int
    precio_unitario: Decimal
    subtotal: Decimal


@strawberry_django.type(IntentoCompra, name='IntentoCompra')
class IntentoCompraType:
    """Compra por QR que espera el pago. Al pagarse se crea el pedido (venta_id) o la preventa (preventa_id)."""

    id: auto
    es_preventa: auto
    estado: EstadoIntentoCompraEnum
    monto_subtotal: Decimal
    costo_envio: Decimal
    monto_total: Decimal
    observacion: auto
    creado_en: datetime
    cliente: ClienteType
    venta_id: strawberry.ID | None
    preventa_id: strawberry.ID | None

    @strawberry_django.field(only=['lineas'])
    def lineas(self) -> list[LineaCompra]:
        return [
            LineaCompra(
                producto_id=str(l['producto_id']), concepto=l['concepto'], cantidad=l['cantidad'],
                precio_unitario=Decimal(l['precio']), subtotal=Decimal(l['precio']) * l['cantidad'],
            )
            for l in self.lineas
        ]

    @strawberry_django.field(description='Cobro en Libélula con el QR (el más reciente)')
    def deuda(self) -> DeudaLibelulaType | None:
        return self.deudas_libelula.order_by('-creado_en').first()
