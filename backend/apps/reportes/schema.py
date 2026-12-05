from datetime import date, datetime
from decimal import Decimal
from enum import Enum

import strawberry
import strawberry_django

from apps.catalogo.types import ProductoType
from apps.core.enums import MetodoPagoEnum, TipoEntregaEnum
from apps.core.graphql import con_permiso, usuario_actual
from apps.pagos.types import EstadoPagoEnum

from . import caja, dashboards, services
from .models import PERMISOS_DASHBOARD

PERMISO = 'reportes.ver_reportes'
# Las consultas de ventas sirven a la página de reportes y al dashboard de ventas
VENTAS = (PERMISO, PERMISOS_DASHBOARD['ventas'])


@strawberry.enum
class TipoMovimientoCaja(Enum):
    COBRO = 'COBRO'
    REEMBOLSO_DANIO = 'REEMBOLSO_DANIO'
    DEVOLUCION_ANULACION = 'DEVOLUCION_ANULACION'


@strawberry.type
class MovimientoCaja:
    hora: datetime
    tipo: TipoMovimientoCaja
    metodo: MetodoPagoEnum
    monto: Decimal = strawberry.field(description='Positivo si entró dinero, negativo si salió')
    documento: str = strawberry.field(description='Código del pedido o la preventa')
    cliente: str
    usuario: str = strawberry.field(description='Quién lo registró')


@strawberry.type
class CajaPorMetodo:
    metodo: MetodoPagoEnum
    entradas: Decimal
    salidas: Decimal
    neto: Decimal
    cantidad: int


@strawberry.type
class CajaPorUsuario:
    nombre: str
    efectivo: Decimal = strawberry.field(description='Efectivo neto que pasó por sus manos (cobros - reembolsos)')
    movimientos: int


@strawberry.type
class CajaDiaria:
    fecha: date
    entradas: Decimal
    salidas: Decimal
    neto: Decimal
    efectivo_esperado: Decimal = strawberry.field(description='Efectivo cobrado - efectivo devuelto: lo que debe haber en caja')
    por_metodo: list[CajaPorMetodo]
    por_usuario: list[CajaPorUsuario]
    movimientos: list[MovimientoCaja]


@strawberry.enum
class Agrupacion(Enum):
    DIA = 'DIA'
    SEMANA = 'SEMANA'
    MES = 'MES'


@strawberry.type
class ResumenDashboard:
    desde: date
    hasta: date
    total_ventas: Decimal = strawberry.field(description='Ventas netas: brutas menos los reembolsos por daño del período')
    ventas_brutas: Decimal
    reembolsado: Decimal = strawberry.field(description='Reembolsos en efectivo por productos dañados pagados en el período')
    cantidad_reembolsos: int
    cantidad_ventas: int
    ticket_promedio: Decimal = strawberry.field(description='Ventas brutas / cantidad de ventas')
    variacion_total: Decimal | None = strawberry.field(description='% respecto al período anterior de igual duración')
    variacion_cantidad: Decimal | None
    pedidos_por_pagar: int
    pedidos_por_preparar: int
    comprobantes_en_revision: int
    entregas_sin_repartidor: int
    preventas_por_convertir: int
    productos_stock_bajo: int
    devoluciones_por_revisar: int = strawberry.field(description='Productos dañados reportados por clientes')
    utilidad_bruta: Decimal = strawberry.field(
        description='Productos vendidos menos su costo (al venderlos), menos los reembolsos por daño del período'
    )
    margen_bruto: Decimal | None = strawberry.field(description='% de utilidad sobre lo vendido en productos (sin envío)')
    lineas_sin_costo: int = strawberry.field(description='Líneas vendidas sin precio de compra: no entran en la utilidad')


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
    utilidad: Decimal | None = strawberry.field(description='(precio - costo) x unidades; null si no tiene costo cargado')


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
class TotalPorEstadoPago:
    estado: EstadoPagoEnum
    cantidad: int
    total: Decimal


@strawberry.type
class AlertaStock:
    producto: ProductoType
    almacen: str
    stock_actual: int
    stock_minimo: int


@strawberry.type
class DashboardInventario:
    unidades_en_stock: int
    valor_venta: Decimal = strawberry.field(description='Stock valorizado a precio de venta')
    valor_costo: Decimal = strawberry.field(description='Stock valorizado a precio de compra (productos con costo cargado)')
    productos_sin_costo: int = strawberry.field(description='Productos con stock y sin precio de compra')
    productos_activos: int
    productos_agotados: int = strawberry.field(description='Activos, que no son preventa, sin unidades')
    productos_stock_bajo: int
    productos_inmoviles: int = strawberry.field(description='Con stock pero sin ventas en el período')
    valor_inmovil: Decimal
    unidades_compradas: int
    unidades_ingresadas: int
    unidades_vendidas: int
    unidades_egresadas: int
    stock_por_categoria: list[TotalPorNombre] = strawberry.field(description='cantidad = unidades, total = valor a precio de venta')
    alertas: list[AlertaStock]


@strawberry.type
class DemoraPorTipo:
    tipo_entrega: TipoEntregaEnum
    cantidad: int
    horas_promedio: Decimal | None


@strawberry.type
class DashboardEntregas:
    pendientes: int
    en_preparacion: int
    listas_para_retiro: int
    en_camino: int
    sin_repartidor: int
    atrasadas: int = strawberry.field(description='Abiertas con la fecha estimada ya vencida')
    entregadas: int
    canceladas: int
    porcentaje_a_tiempo: Decimal | None = strawberry.field(description='Entregadas hasta su fecha estimada (de las que tenían una)')
    horas_promedio: Decimal | None = strawberry.field(description='Del pedido a la entrega')
    por_tipo: list[DemoraPorTipo]
    por_repartidor: list[TotalPorNombre]
    serie: list[PuntoSerie]


@strawberry.type
class PuntoComprasVentas:
    periodo: date
    compras: Decimal
    ventas: Decimal


@strawberry.type
class DashboardCompras:
    total_compras: Decimal
    cantidad_compras: int
    compra_promedio: Decimal
    variacion_total: Decimal | None
    unidades_compradas: int
    proveedores: int
    anuladas: int
    total_ventas: Decimal = strawberry.field(description='Ventas netas del período (para comparar)')
    serie: list[PuntoComprasVentas]
    por_proveedor: list[TotalPorNombre]
    mas_comprados: list[TotalPorNombre]


@strawberry.type
class DashboardClientes:
    clientes_total: int
    clientes_nuevos: int
    variacion_nuevos: Decimal | None
    compradores: int = strawberry.field(description='Clientes con al menos una venta en el período')
    recurrentes: int = strawberry.field(description='Clientes con dos o más ventas en el período')
    total_cobrado: Decimal
    reembolsado: Decimal = strawberry.field(description='Devuelto a clientes por productos dañados en el período')
    pedidos_cancelados: int
    monto_cancelado: Decimal
    mejores_clientes: list[TotalPorNombre]
    por_departamento: list[TotalPorNombre]
    pagos_por_estado: list[TotalPorEstadoPago]
    por_metodo: list[TotalPorMetodo]


def _lista(tipo, filas):
    return [tipo(**f) for f in filas]


@strawberry.type
class Query:
    @strawberry_django.field(
        extensions=con_permiso(*VENTAS),
        description='Indicadores del período (por defecto, últimos 30 días) y pendientes de atención',
    )
    def resumen_dashboard(self, desde: date | None = None, hasta: date | None = None) -> ResumenDashboard:
        return ResumenDashboard(**services.resumen(services.rango(desde, hasta)))

    @strawberry_django.field(extensions=con_permiso(*VENTAS), description='Serie para gráfico; incluye períodos en cero')
    def ventas_por_periodo(
        self, desde: date | None = None, hasta: date | None = None, agrupacion: Agrupacion = Agrupacion.DIA
    ) -> list[PuntoSerie]:
        return [PuntoSerie(**p) for p in services.ventas_por_periodo(services.rango(desde, hasta), agrupacion.value)]

    @strawberry_django.field(extensions=con_permiso(*VENTAS))
    def productos_mas_vendidos(
        self, desde: date | None = None, hasta: date | None = None, limite: int = 10
    ) -> list[ProductoVendido]:
        limite = max(1, min(limite, 50))
        return [ProductoVendido(**p) for p in services.productos_mas_vendidos(services.rango(desde, hasta), limite)]

    @strawberry_django.field(extensions=con_permiso(*VENTAS))
    def ventas_por_categoria(self, desde: date | None = None, hasta: date | None = None) -> list[TotalPorNombre]:
        return [TotalPorNombre(**f) for f in services.ventas_por_categoria(services.rango(desde, hasta))]

    @strawberry_django.field(extensions=con_permiso(*VENTAS), description='Dinero cobrado (pagos verificados)')
    def ingresos_por_metodo_pago(self, desde: date | None = None, hasta: date | None = None) -> list[TotalPorMetodo]:
        return [TotalPorMetodo(**f) for f in services.ingresos_por_metodo(services.rango(desde, hasta))]

    @strawberry_django.field(extensions=con_permiso(*VENTAS))
    def ventas_por_tipo_entrega(self, desde: date | None = None, hasta: date | None = None) -> list[TotalPorTipoEntrega]:
        return [
            TotalPorTipoEntrega(tipo_entrega=f['tipo'], cantidad=f['cantidad'], total=f['total'])
            for f in services.ventas_por_tipo_entrega(services.rango(desde, hasta))
        ]

    @strawberry_django.field(extensions=con_permiso(PERMISO))
    def compras_por_proveedor(self, desde: date | None = None, hasta: date | None = None) -> list[TotalPorNombre]:
        return [TotalPorNombre(**f) for f in services.compras_por_proveedor(services.rango(desde, hasta))]

    @strawberry_django.field(
        extensions=con_permiso(*VENTAS),
        description='Entradas y salidas de dinero de un día (por defecto, hoy) y el efectivo que debe haber en caja',
    )
    def caja_diaria(self, fecha: date | None = None) -> CajaDiaria:
        datos = caja.caja(fecha or services.rango().hasta)
        return CajaDiaria(
            **{k: v for k, v in datos.items() if k not in ('por_metodo', 'por_usuario', 'movimientos')},
            por_metodo=_lista(CajaPorMetodo, datos['por_metodo']),
            por_usuario=_lista(CajaPorUsuario, datos['por_usuario']),
            movimientos=[MovimientoCaja(**{**m, 'tipo': TipoMovimientoCaja(m['tipo'])}) for m in datos['movimientos']],
        )

    # ------------------------------------------------------------ Dashboards por área

    @strawberry_django.field(extensions=con_permiso(PERMISOS_DASHBOARD['inventario']))
    def dashboard_inventario(self, desde: date | None = None, hasta: date | None = None) -> DashboardInventario:
        datos = dashboards.inventario(services.rango(desde, hasta))
        datos['stock_por_categoria'] = _lista(TotalPorNombre, datos['stock_por_categoria'])
        datos['alertas'] = [
            AlertaStock(producto=c.producto, almacen=c.almacen.nombre, stock_actual=c.stock_actual, stock_minimo=c.stock_minimo)
            for c in datos['alertas']
        ]
        return DashboardInventario(**datos)

    @strawberry_django.field(
        extensions=con_permiso(PERMISOS_DASHBOARD['entregas']),
        description='Supervisores ven todas las entregas; un repartidor, solo las suyas',
    )
    def dashboard_entregas(
        self, info: strawberry.Info, desde: date | None = None, hasta: date | None = None,
        agrupacion: Agrupacion = Agrupacion.DIA,
    ) -> DashboardEntregas:
        datos = dashboards.entregas(services.rango(desde, hasta), usuario_actual(info), agrupacion.value)
        datos['por_tipo'] = _lista(DemoraPorTipo, datos['por_tipo'])
        datos['por_repartidor'] = _lista(TotalPorNombre, datos['por_repartidor'])
        datos['serie'] = _lista(PuntoSerie, datos['serie'])
        return DashboardEntregas(**datos)

    @strawberry_django.field(extensions=con_permiso(PERMISOS_DASHBOARD['compras']))
    def dashboard_compras(
        self, desde: date | None = None, hasta: date | None = None, agrupacion: Agrupacion = Agrupacion.DIA
    ) -> DashboardCompras:
        datos = dashboards.compras(services.rango(desde, hasta), agrupacion.value)
        datos['serie'] = _lista(PuntoComprasVentas, datos['serie'])
        datos['por_proveedor'] = _lista(TotalPorNombre, datos['por_proveedor'])
        datos['mas_comprados'] = _lista(TotalPorNombre, datos['mas_comprados'])
        return DashboardCompras(**datos)

    @strawberry_django.field(extensions=con_permiso(PERMISOS_DASHBOARD['clientes']))
    def dashboard_clientes(self, desde: date | None = None, hasta: date | None = None) -> DashboardClientes:
        datos = dashboards.clientes(services.rango(desde, hasta))
        datos['mejores_clientes'] = _lista(TotalPorNombre, datos['mejores_clientes'])
        datos['por_departamento'] = _lista(TotalPorNombre, datos['por_departamento'])
        datos['pagos_por_estado'] = _lista(TotalPorEstadoPago, datos['pagos_por_estado'])
        datos['por_metodo'] = _lista(TotalPorMetodo, datos['por_metodo'])
        return DashboardClientes(**datos)
