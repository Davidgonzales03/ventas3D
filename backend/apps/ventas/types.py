from datetime import date, datetime
from decimal import Decimal

import strawberry
import strawberry_django
from strawberry import auto

from apps.catalogo.types import ProductoType
from apps.core.archivos import url_absoluta
from apps.core.enums import DepartamentoEnum, HorarioEntregaEnum, MetodoPagoEnum, TipoEntregaEnum
from apps.core.types import UsuarioResumen, resumen_usuario
from apps.entregas.models import Entrega
from apps.entregas.types import EntregaType
from apps.inventario.types import AlmacenType
from apps.pagos.types import PagoType
from apps.usuarios.types import ClienteType

from . import devoluciones, services
from .models import (
    DetalleDevolucion,
    DetallePreventa,
    DetalleVenta,
    Devolucion,
    NotaVenta,
    Preventa,
    ProductoDaniado,
    TarifaDepartamento,
    TarifaDistancia,
)
from .tipos_envio import FlotaType, TerminalBusesType

EstadoVentaEnum = strawberry.enum(NotaVenta.Estado, name='EstadoVenta')
EstadoPagoVentaEnum = strawberry.enum(NotaVenta.EstadoPago, name='EstadoPagoVenta')
EstadoPreventaEnum = strawberry.enum(Preventa.Estado, name='EstadoPreventa')
EstadoDevolucionEnum = strawberry.enum(Devolucion.Estado, name='EstadoDevolucion')
MetodoReembolsoEnum = strawberry.enum(Devolucion.MetodoReembolso, name='MetodoReembolso')
EstadoProductoDaniadoEnum = strawberry.enum(ProductoDaniado.Estado, name='EstadoProductoDaniado')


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


@strawberry_django.type(DetalleDevolucion, name='DetalleDevolucion')
class DetalleDevolucionType:
    id: auto
    cantidad: auto = strawberry_django.field(description='Unidades dañadas que vuelven a la tienda')
    precio_unitario: Decimal

    @strawberry_django.field(select_related=['detalle_venta__control__producto'])
    def producto(self) -> ProductoType:
        return self.detalle_venta.control.producto

    @strawberry_django.field(select_related=['detalle_venta'])
    def detalle_venta_id(self) -> strawberry.ID:
        return strawberry.ID(str(self.detalle_venta_id))

    @strawberry_django.field(only=['cantidad', 'precio_unitario'])
    def subtotal(self) -> Decimal:
        return self.subtotal


@strawberry_django.type(Devolucion, name='Devolucion')
class DevolucionType:
    id: auto
    estado: EstadoDevolucionEnum
    motivo: auto
    porcentaje_reembolso: Decimal
    monto_reembolso: Decimal = strawberry_django.field(description='Porcentaje del precio de los productos dañados (sin envío)')
    metodo_reembolso: MetodoReembolsoEnum
    fecha_limite: datetime = strawberry_django.field(
        description='Hasta cuándo deben llegar los productos (o, desde otro departamento, informarse su envío)'
    )
    guia_envio: auto = strawberry_django.field(description='Flota y encomienda con que el cliente mandó los productos')
    fecha_envio_cliente: datetime | None
    costo_flete: Decimal | None = strawberry_django.field(description='Flete del envío de vuelta que pagó la tienda')
    respuesta: auto = strawberry_django.field(description='Estado en que llegó el producto, o motivo del rechazo')
    fecha_resolucion: datetime | None = strawberry_django.field(description='Cuándo se reembolsó, se rechazó o venció')
    creado_en: datetime
    detalles: list[DetalleDevolucionType] = strawberry_django.field(description='Productos dañados que vuelven a la tienda')

    @strawberry_django.field(only=['foto_danio'])
    def foto_url(self, info: strawberry.Info) -> str:
        return url_absoluta(info, self.foto_danio)

    @strawberry_django.field(only=['qr_cobro'], description='Envío a otro departamento: QR donde se le paga al cliente')
    def qr_cobro_url(self, info: strawberry.Info) -> str | None:
        return url_absoluta(info, self.qr_cobro)

    @strawberry_django.field(only=['comprobante_reembolso'], description='Comprobante del pago QR al cliente')
    def comprobante_url(self, info: strawberry.Info) -> str | None:
        return url_absoluta(info, self.comprobante_reembolso)

    @strawberry_django.field(select_related=['venta'])
    def venta_id(self) -> strawberry.ID:
        return strawberry.ID(str(self.venta_id))

    @strawberry_django.field(select_related=['venta'], description='Código del pedido, p. ej. V-000123')
    def codigo_venta(self) -> str:
        return self.venta.codigo

    @strawberry_django.field(select_related=['venta'], description='Total que pagó el cliente (envío incluido)')
    def monto_pagado(self) -> Decimal:
        return self.venta.monto_total

    @strawberry_django.field(select_related=['venta__cliente'])
    def cliente(self) -> ClienteType:
        return self.venta.cliente

    @strawberry_django.field(select_related=['usuario'])
    def gestionado_por(self) -> UsuarioResumen | None:
        return resumen_usuario(self.usuario)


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

    @strawberry_django.field(select_related=['devolucion'], description='Devolución por producto dañado, si se pidió')
    def devolucion(self) -> DevolucionType | None:
        try:
            return self.devolucion
        except Devolucion.DoesNotExist:
            return None

    @strawberry_django.field(
        select_related=['entrega'], only=['estado', 'entrega__fecha_entrega'],
        description='Pedido entregado: hasta cuándo el cliente puede reportar un producto dañado',
    )
    def plazo_reporte_danio(self) -> datetime | None:
        return devoluciones.plazo_para_reportar(self)

    @strawberry_django.field(select_related=['entrega'], description='El cliente todavía puede reportar un producto dañado')
    def puede_reportar_danio(self) -> bool:
        return devoluciones.puede_reportar(self)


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


# ---------------------------------------------------------------- Productos dañados

@strawberry_django.type(ProductoDaniado, name='ProductoDaniado')
class ProductoDaniadoType:
    id: auto
    estado: EstadoProductoDaniadoEnum
    cantidad: auto
    costo_unitario: Decimal | None = strawberry_django.field(description='Precio de compra al recibirlo')
    observacion: auto
    fecha_resolucion: datetime | None
    creado_en: datetime

    @strawberry_django.field(select_related=['producto'])
    def producto(self) -> ProductoType:
        return self.producto

    @strawberry_django.field(only=['cantidad', 'costo_unitario'], description='Costo total (lo que se pierde si se desecha)')
    def valor(self) -> Decimal:
        return Decimal(self.valor)

    @strawberry_django.field(select_related=['proveedor'], description='Proveedor al que se reclamó la garantía')
    def proveedor(self) -> str | None:
        return self.proveedor.empresa if self.proveedor else None

    @strawberry_django.field(select_related=['ingreso'], description='Ingreso con que volvió al stock')
    def ingreso_id(self) -> strawberry.ID | None:
        return strawberry.ID(str(self.ingreso_id)) if self.ingreso_id else None

    @strawberry_django.field(select_related=['detalle_devolucion__devolucion'])
    def devolucion(self) -> DevolucionType:
        return self.detalle_devolucion.devolucion

    @strawberry_django.field(select_related=['usuario'])
    def gestionado_por(self) -> UsuarioResumen | None:
        return resumen_usuario(self.usuario)
