from datetime import date, datetime
from decimal import Decimal

import strawberry
import strawberry_django
from strawberry import auto

from apps.catalogo.types import ProductoType
from apps.core.enums import DepartamentoEnum, HorarioEntregaEnum, MetodoPagoEnum, TipoEntregaEnum
from apps.core.types import UsuarioResumen, resumen_usuario
from apps.entregas.models import Entrega
from apps.entregas.types import EntregaType
from apps.inventario.types import AlmacenType
from apps.pagos.types import PagoType
from apps.usuarios.types import ClienteType

from . import services
from .models import DetallePreventa, DetalleVenta, NotaVenta, Preventa, TarifaDepartamento, TarifaDistancia
from .tipos_envio import FlotaType, TerminalBusesType

EstadoVentaEnum = strawberry.enum(NotaVenta.Estado, name='EstadoVenta')
EstadoPagoVentaEnum = strawberry.enum(NotaVenta.EstadoPago, name='EstadoPagoVenta')
EstadoPreventaEnum = strawberry.enum(Preventa.Estado, name='EstadoPreventa')


# ---------------------------------------------------------------- Tarifas y cotización

@strawberry_django.type(TarifaDepartamento, name='TarifaDepartamento')
class TarifaDepartamentoType:
    id: auto
    departamento: DepartamentoEnum
    costo: Decimal
    dias_estimados: auto
    activo: auto


@strawberry_django.type(TarifaDistancia, name='TarifaDistancia')
class TarifaDistanciaType:
    id: auto
    km_desde: Decimal
    km_hasta: Decimal
    costo: Decimal
    activo: auto


@strawberry.type
class CotizacionEnvio:
    tipo_entrega: TipoEntregaEnum
    costo: Decimal
    distancia_km: Decimal | None
    dias_estimados: int


@strawberry.type
class ItemCarrito:
    producto_id: strawberry.ID
    producto: ProductoType | None
    cantidad: int
    precio_unitario: Decimal
    subtotal: Decimal
    stock_disponible: int
    disponible: bool
    mensaje: str | None


@strawberry.type
class RevisionCarrito:
    items: list[ItemCarrito]
    subtotal: Decimal
    valido: bool = strawberry.field(description='true si todos los productos pueden comprarse en la cantidad pedida')


# ---------------------------------------------------------------- Venta

@strawberry_django.type(DetalleVenta, name='DetalleVenta')
class DetalleVentaType:
    id: auto
    cantidad: auto
    precio_unitario: Decimal

    @strawberry_django.field(select_related=['control__producto'])
    def producto(self) -> ProductoType:
        return self.control.producto

    @strawberry_django.field(select_related=['control__almacen'])
    def almacen(self) -> AlmacenType:
        return self.control.almacen

    @strawberry_django.field(only=['cantidad', 'precio_unitario'])
    def subtotal(self) -> Decimal:
        return self.subtotal


@strawberry_django.type(NotaVenta, name='NotaVenta')
class NotaVentaType:
    id: auto
    fecha_venta: datetime
    monto_subtotal: Decimal
    costo_envio: Decimal
    monto_total: Decimal
    metodo_pago: MetodoPagoEnum
    estado: EstadoVentaEnum
    estado_pago: EstadoPagoVentaEnum
    cliente: ClienteType
    detalles: list[DetalleVentaType]
    pagos: list[PagoType]
    fecha_anulacion: datetime | None
    motivo_anulacion: auto
    creado_en: datetime

    @strawberry_django.field(only=['id'], description='Código legible, p. ej. V-000123')
    def codigo(self) -> str:
        return self.codigo

    @strawberry_django.field(select_related=['entrega'])
    def entrega(self) -> EntregaType | None:
        try:
            return self.entrega
        except Entrega.DoesNotExist:
            return None

    @strawberry_django.field(select_related=['preventa'])
    def codigo_preventa(self) -> str | None:
        return self.preventa.codigo if self.preventa_id else None

    @strawberry_django.field(select_related=['usuario'])
    def gestionado_por(self) -> UsuarioResumen | None:
        return resumen_usuario(self.usuario)

    @strawberry_django.field(select_related=['anulado_por'])
    def anulado_por(self) -> UsuarioResumen | None:
        return resumen_usuario(self.anulado_por)

    @strawberry_django.field(
        only=['estado', 'estado_pago', 'metodo_pago', 'creado_en'],
        description='Para pedidos QR pendientes: hasta cuándo se puede pagar',
    )
    def fecha_limite_pago(self) -> datetime | None:
        return services.fecha_limite_pago(self)


# ---------------------------------------------------------------- Preventa

@strawberry_django.type(DetallePreventa, name='DetallePreventa')
class DetallePreventaType:
    id: auto
    producto: ProductoType
    cantidad: auto
    precio_unitario: Decimal

    @strawberry_django.field(only=['cantidad', 'precio_unitario'])
    def subtotal(self) -> Decimal:
        return self.subtotal


@strawberry_django.type(Preventa, name='Preventa')
class PreventaType:
    id: auto
    fecha_reserva: datetime
    fecha_estimada: date | None
    monto_subtotal: Decimal
    costo_envio: Decimal
    monto_total: Decimal
    metodo_pago: MetodoPagoEnum
    estado: EstadoPreventaEnum
    tipo_entrega: TipoEntregaEnum
    nombre_receptor: auto
    telefono_receptor: auto
    departamento_envio: DepartamentoEnum
    ciudad_envio: auto
    direccion_envio: auto
    latitud: Decimal | None
    longitud: Decimal | None
    distancia_km: Decimal | None
    referencia: auto
    horario_preferido: HorarioEntregaEnum
    ci_receptor: auto
    terminal: TerminalBusesType | None
    flota: FlotaType | None
    cliente: ClienteType
    detalles: list[DetallePreventaType]
    pagos: list[PagoType]
    fecha_anulacion: datetime | None
    motivo_anulacion: auto
    creado_en: datetime

    @strawberry_django.field(only=['id'])
    def codigo(self) -> str:
        return self.codigo

    @strawberry_django.field(description='Venta generada al convertir la preventa')
    def venta(self) -> NotaVentaType | None:
        try:
            return self.venta
        except NotaVenta.DoesNotExist:
            return None

    @strawberry_django.field(select_related=['usuario'])
    def gestionado_por(self) -> UsuarioResumen | None:
        return resumen_usuario(self.usuario)

    @strawberry_django.field(only=['estado', 'metodo_pago', 'creado_en'])
    def fecha_limite_pago(self) -> datetime | None:
        return services.fecha_limite_pago(self)
