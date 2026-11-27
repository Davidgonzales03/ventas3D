from datetime import date, datetime
from decimal import Decimal

import strawberry
import strawberry_django
from strawberry import auto

from apps.core.archivos import url_absoluta
from apps.core.enums import DepartamentoEnum, HorarioEntregaEnum, MetodoPagoEnum, TipoEntregaEnum
from apps.core.types import UsuarioResumen, resumen_usuario

from apps.ventas.models import NotaVenta
from apps.ventas.tipos_envio import FlotaType, TerminalBusesType

from . import services
from .models import Entrega

EstadoEntregaEnum = strawberry.enum(Entrega.Estado, name='EstadoEntrega')


@strawberry.type
class PasoSeguimiento:
    clave: str
    titulo: str
    completado: bool
    fecha: datetime | None


@strawberry_django.type(Entrega, name='Entrega')
class EntregaType:
    id: auto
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
    estado: EstadoEntregaEnum
    empresa_transportadora: auto
    numero_guia: auto
    fecha_estimada: date | None
    fecha_asignacion: datetime | None
    fecha_despacho: datetime | None
    fecha_entrega: datetime | None
    observacion: auto

    @strawberry_django.field(select_related=['repartidor'])
    def repartidor(self) -> UsuarioResumen | None:
        return resumen_usuario(self.repartidor)

    @strawberry_django.field(only=['foto_paquete'])
    def foto_paquete_url(self, info: strawberry.Info) -> str | None:
        return url_absoluta(info, self.foto_paquete)

    @strawberry_django.field(only=['evidencia_entrega'])
    def evidencia_url(self, info: strawberry.Info) -> str | None:
        return url_absoluta(info, self.evidencia_entrega)

    @strawberry_django.field(only=['comprobante_envio'])
    def comprobante_envio_url(self, info: strawberry.Info) -> str | None:
        return url_absoluta(info, self.comprobante_envio)

    # Datos de la venta que necesita el repartidor (sin depender del tipo NotaVenta)
    @strawberry_django.field(only=['venta_id'])
    def venta_id(self) -> strawberry.ID:
        return strawberry.ID(str(self.venta_id))

    @strawberry_django.field(select_related=['venta'])
    def codigo_venta(self) -> str:
        return self.venta.codigo

    @strawberry_django.field(select_related=['venta'])
    def metodo_pago(self) -> MetodoPagoEnum:
        return self.venta.metodo_pago

    @strawberry_django.field(select_related=['venta'], description='Monto a cobrar en efectivo al entregar (0 si ya está pagado)')
    def monto_a_cobrar(self) -> Decimal:
        venta = self.venta
        return venta.monto_total if venta.estado_pago == NotaVenta.EstadoPago.PENDIENTE else Decimal('0.00')

    @strawberry_django.field(
        select_related=['venta'],
        only=['estado', 'tipo_entrega', 'fecha_despacho', 'fecha_entrega'],
        description='Línea de tiempo del pedido para el cliente',
    )
    def seguimiento(self) -> list[PasoSeguimiento]:
        return [PasoSeguimiento(**vars(p)) for p in services.seguimiento(self)]
