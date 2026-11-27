"""Consultas agregadas para reportes y dashboard.

Una "venta" en los reportes es una nota de venta PAGADA y no CANCELADA (ingreso real),
contada por su fecha de venta en la zona horaria de la tienda.
"""

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.db.models import Count, DecimalField, ExpressionWrapper, F, Sum, Value
from django.db.models.functions import Coalesce, TruncDay, TruncMonth, TruncWeek
from django.utils import timezone

from apps.catalogo.models import Producto
from apps.compras.models import NotaCompra
from apps.core.choices import EstadoMovimiento, TipoEntrega
from apps.core.errors import ErrorNegocio
from apps.entregas.models import Entrega
from apps.inventario.models import ControlProducto
from apps.pagos.models import Pago
from apps.ventas.models import DetalleVenta, NotaVenta, Preventa

CERO = Decimal('0.00')
MAX_DIAS = 366
DIAS_POR_DEFECTO = 30


# ---------------------------------------------------------------- Rango de fechas

@dataclass
class Rango:
    desde: date
    hasta: date

    @property
    def inicio(self):
        return timezone.make_aware(datetime.combine(self.desde, time.min))

    @property
    def fin(self):
        """Exclusivo: el día siguiente a `hasta` a las 00:00."""
        return timezone.make_aware(datetime.combine(self.hasta + timedelta(days=1), time.min))

    @property
    def dias(self):
        return (self.hasta - self.desde).days + 1

    def anterior(self):
        """Período inmediatamente anterior, de la misma duración (para comparar)."""
        return Rango(self.desde - timedelta(days=self.dias), self.desde - timedelta(days=1))


def rango(desde=None, hasta=None):
    hasta = hasta or timezone.localdate()
    desde = desde or hasta - timedelta(days=DIAS_POR_DEFECTO - 1)
    if desde > hasta:
        raise ErrorNegocio('La fecha "desde" no puede ser posterior a "hasta".')
    if (hasta - desde).days + 1 > MAX_DIAS:
        raise ErrorNegocio(f'El rango no puede superar {MAX_DIAS} días.')
    return Rango(desde, hasta)


def ventas_validas(r):
    return NotaVenta.objects.filter(
        estado_pago=NotaVenta.EstadoPago.PAGADO, fecha_venta__gte=r.inicio, fecha_venta__lt=r.fin
    ).exclude(estado=NotaVenta.Estado.CANCELADA)


def _subtotal_linea():
    return ExpressionWrapper(F('cantidad') * F('precio_unitario'), output_field=DecimalField(max_digits=14, decimal_places=2))


def _variacion(actual, anterior):
    """Variación porcentual respecto al período anterior (None si antes no hubo nada)."""
    if not anterior:
        return None
    return (Decimal(actual - anterior) / Decimal(anterior) * 100).quantize(Decimal('0.1'))


# ---------------------------------------------------------------- Dashboard

def resumen(r):
    def totales(rg):
        datos = ventas_validas(rg).aggregate(total=Coalesce(Sum('monto_total'), Value(CERO)), cantidad=Count('id'))
        return datos['total'], datos['cantidad']

    total, cantidad = totales(r)
    total_ant, cantidad_ant = totales(r.anterior())
    return {
        'desde': r.desde,
        'hasta': r.hasta,
        'total_ventas': total,
        'cantidad_ventas': cantidad,
        'ticket_promedio': (total / cantidad).quantize(CERO) if cantidad else CERO,
        'variacion_total': _variacion(total, total_ant),
        'variacion_cantidad': _variacion(cantidad, cantidad_ant),
        # Pendientes de atención (no dependen del rango)
        'pedidos_por_pagar': NotaVenta.objects.filter(estado=NotaVenta.Estado.PENDIENTE).count(),
        'pedidos_por_preparar': NotaVenta.objects.filter(estado=NotaVenta.Estado.CONFIRMADA).count(),
        'comprobantes_en_revision': Pago.objects.filter(estado=Pago.Estado.PENDIENTE).count(),
        'entregas_sin_repartidor': Entrega.objects.filter(
            tipo_entrega=TipoEntrega.DOMICILIO_CIUDAD,
            repartidor__isnull=True,
            estado__in=[Entrega.Estado.PENDIENTE, Entrega.Estado.EN_PREPARACION],
        ).count(),
        'preventas_por_convertir': Preventa.objects.filter(estado=Preventa.Estado.CONFIRMADA).count(),
        'productos_stock_bajo': ControlProducto.objects.filter(
            stock_actual__lte=F('stock_minimo'), almacen__activo=True
        ).count(),
    }


# ---------------------------------------------------------------- Series y rankings

TRUNC = {'DIA': TruncDay, 'SEMANA': TruncWeek, 'MES': TruncMonth}


def _inicio_periodo(fecha, agrupacion):
    if agrupacion == 'SEMANA':
        return fecha - timedelta(days=fecha.weekday())  # lunes
    if agrupacion == 'MES':
        return fecha.replace(day=1)
    return fecha


def _siguiente_periodo(fecha, agrupacion):
    if agrupacion == 'SEMANA':
        return fecha + timedelta(days=7)
    if agrupacion == 'MES':
        return (fecha.replace(day=28) + timedelta(days=4)).replace(day=1)
    return fecha + timedelta(days=1)


def ventas_por_periodo(r, agrupacion='DIA'):
    """Serie lista para graficar: incluye los períodos sin ventas (en cero)."""
    filas = (
        ventas_validas(r)
        .annotate(periodo=TRUNC[agrupacion]('fecha_venta'))
        .values('periodo')
        .annotate(total=Sum('monto_total'), cantidad=Count('id'))
    )
    por_periodo = {fila['periodo'].date(): fila for fila in filas}
    serie, actual = [], _inicio_periodo(r.desde, agrupacion)
    while actual <= r.hasta:
        fila = por_periodo.get(actual, {})
        serie.append({'periodo': actual, 'total': fila.get('total') or CERO, 'cantidad': fila.get('cantidad') or 0})
        actual = _siguiente_periodo(actual, agrupacion)
    return serie


def productos_mas_vendidos(r, limite=10):
    filas = (
        DetalleVenta.objects.filter(venta__in=ventas_validas(r))
        .values('control__producto_id')
        # El alias no puede llamarse 'cantidad': taparía la columna que usa _subtotal_linea()
        .annotate(unidades=Sum('cantidad'), total=Sum(_subtotal_linea()))
        .order_by('-unidades', '-total')[:limite]
    )
    productos = Producto.objects.in_bulk([f['control__producto_id'] for f in filas])
    return [
        {'producto': productos[f['control__producto_id']], 'cantidad': f['unidades'], 'total': f['total']}
        for f in filas
    ]


def ventas_por_categoria(r):
    filas = (
        DetalleVenta.objects.filter(venta__in=ventas_validas(r))
        .values(nombre=F('control__producto__categoria__nombre'))
        .annotate(unidades=Sum('cantidad'), total=Sum(_subtotal_linea()))
        .order_by('-total')
    )
    return [{'nombre': f['nombre'], 'cantidad': f['unidades'], 'total': f['total']} for f in filas]


def ingresos_por_metodo(r):
    """Dinero efectivamente cobrado (pagos verificados) por método, según la fecha de verificación."""
    return list(
        Pago.objects.filter(
            estado=Pago.Estado.VERIFICADO, fecha_verificacion__gte=r.inicio, fecha_verificacion__lt=r.fin
        )
        .values('metodo')
        .annotate(cantidad=Count('id'), total=Sum('monto'))
        .order_by('-total')
    )


def ventas_por_tipo_entrega(r):
    return list(
        ventas_validas(r)
        .values(tipo=F('entrega__tipo_entrega'))
        .annotate(cantidad=Count('id'), total=Sum('monto_total'))
        .order_by('-cantidad')
    )


def compras_por_proveedor(r):
    return list(
        NotaCompra.objects.filter(estado=EstadoMovimiento.REGISTRADO, fecha__gte=r.inicio, fecha__lt=r.fin)
        .values(nombre=F('proveedor__empresa'))
        .annotate(cantidad=Count('id'), total=Sum('total'))
        .order_by('-total')
    )
