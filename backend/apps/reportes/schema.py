from datetime import date
from decimal import Decimal
from enum import Enum

import strawberry
import strawberry_django

from apps.catalogo.types import ProductoType
from apps.core.enums import MetodoPagoEnum, TipoEntregaEnum
from apps.core.graphql import con_permiso

from . import services

PERMISO = 'reportes.ver_reportes'


@strawberry.enum
class Agrupacion(Enum):
    DIA = 'DIA'
    SEMANA = 'SEMANA'
    MES = 'MES'


@strawberry.type
class ResumenDashboard:
    desde: date
    hasta: date
    total_ventas: Decimal
    cantidad_ventas: int
    ticket_promedio: Decimal
    variacion_total: Decimal | None = strawberry.field(description='% respecto al período anterior de igual duración')
    variacion_cantidad: Decimal | None
    pedidos_por_pagar: int
    pedidos_por_preparar: int
    comprobantes_en_revision: int
    entregas_sin_repartidor: int
    preventas_por_convertir: int
    productos_stock_bajo: int


@strawberry.type
class PuntoSerie:
    periodo: date
    total: Decimal
    cantidad: int


@strawberry.type
class ProductoVendido:
    producto: ProductoType
    cantidad: int
    total: Decimal


@strawberry.type
class TotalPorNombre:
    nombre: str
    cantidad: int
    total: Decimal


@strawberry.type
class TotalPorMetodo:
    metodo: MetodoPagoEnum
    cantidad: int
    total: Decimal


@strawberry.type
class TotalPorTipoEntrega:
    tipo_entrega: TipoEntregaEnum
    cantidad: int
    total: Decimal


@strawberry.type
class Query:
    @strawberry_django.field(
        extensions=con_permiso(PERMISO),
        description='Indicadores del período (por defecto, últimos 30 días) y pendientes de atención',
    )
    def resumen_dashboard(self, desde: date | None = None, hasta: date | None = None) -> ResumenDashboard:
        return ResumenDashboard(**services.resumen(services.rango(desde, hasta)))

    @strawberry_django.field(extensions=con_permiso(PERMISO), description='Serie para gráfico; incluye períodos en cero')
    def ventas_por_periodo(
        self, desde: date | None = None, hasta: date | None = None, agrupacion: Agrupacion = Agrupacion.DIA
    ) -> list[PuntoSerie]:
        return [PuntoSerie(**p) for p in services.ventas_por_periodo(services.rango(desde, hasta), agrupacion.value)]

    @strawberry_django.field(extensions=con_permiso(PERMISO))
    def productos_mas_vendidos(
        self, desde: date | None = None, hasta: date | None = None, limite: int = 10
    ) -> list[ProductoVendido]:
        limite = max(1, min(limite, 50))
        return [ProductoVendido(**p) for p in services.productos_mas_vendidos(services.rango(desde, hasta), limite)]

    @strawberry_django.field(extensions=con_permiso(PERMISO))
    def ventas_por_categoria(self, desde: date | None = None, hasta: date | None = None) -> list[TotalPorNombre]:
        return [TotalPorNombre(**f) for f in services.ventas_por_categoria(services.rango(desde, hasta))]

    @strawberry_django.field(extensions=con_permiso(PERMISO), description='Dinero cobrado (pagos verificados)')
    def ingresos_por_metodo_pago(self, desde: date | None = None, hasta: date | None = None) -> list[TotalPorMetodo]:
        return [TotalPorMetodo(**f) for f in services.ingresos_por_metodo(services.rango(desde, hasta))]

    @strawberry_django.field(extensions=con_permiso(PERMISO))
    def ventas_por_tipo_entrega(self, desde: date | None = None, hasta: date | None = None) -> list[TotalPorTipoEntrega]:
        return [
            TotalPorTipoEntrega(tipo_entrega=f['tipo'], cantidad=f['cantidad'], total=f['total'])
            for f in services.ventas_por_tipo_entrega(services.rango(desde, hasta))
        ]

    @strawberry_django.field(extensions=con_permiso(PERMISO))
    def compras_por_proveedor(self, desde: date | None = None, hasta: date | None = None) -> list[TotalPorNombre]:
        return [TotalPorNombre(**f) for f in services.compras_por_proveedor(services.rango(desde, hasta))]
