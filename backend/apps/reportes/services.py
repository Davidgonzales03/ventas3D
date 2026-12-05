"""Consultas agregadas para reportes y dashboard.

Una "venta" en los reportes es una nota de venta PAGADA y no CANCELADA (ingreso real),
contada por su fecha de venta en la zona horaria de la tienda.

El total de ventas es NETO: se le restan los reembolsos en efectivo por productos dañados, en el
período en que se pagaron (no en el de la venta original, para no cambiar períodos ya cerrados).
Las unidades vendidas, los rankings y las distribuciones siguen contando la venta completa.
"""

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.db.models import Count, DecimalField, ExpressionWrapper, F, Q, Sum, Value
from django.db.models.functions import Coalesce, TruncDay, TruncMonth, TruncWeek
from django.utils import timezone

from apps.catalogo.models import Producto
from apps.compras.models import NotaCompra
from apps.core.choices import EstadoMovimiento, TipoEntrega
from apps.core.errors import ErrorNegocio
from apps.entregas.models import Entrega
from apps.inventario.models import ControlProducto
from apps.pagos.models import Pago
from apps.ventas.devoluciones import expirar_vencidas
from apps.ventas.models import DetalleVenta, Devolucion, NotaVenta, Preventa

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


def como_dinero(expresion):
    return ExpressionWrapper(expresion, output_field=DecimalField(max_digits=14, decimal_places=2))


def reembolsos(r):
    """Reembolsos en efectivo por productos dañados pagados en el período."""
    return Devolucion.objects.filter(
        estado=Devolucion.Estado.REEMBOLSADA, fecha_resolucion__gte=r.inicio, fecha_resolucion__lt=r.fin
    )


def totales_ventas(r):
    """(ventas brutas, reembolsado, cantidad de ventas, cantidad de reembolsos) del período."""
    ventas = ventas_validas(r).aggregate(total=Coalesce(Sum('monto_total'), Value(CERO)), cantidad=Count('id'))
    devuelto = reembolsos(r).aggregate(total=Coalesce(Sum('monto_reembolso'), Value(CERO)), cantidad=Count('id'))
    return ventas['total'], devuelto['total'], ventas['cantidad'], devuelto['cantidad']


def subtotal_linea():
    return como_dinero(F('cantidad') * F('precio_unitario'))


def utilidad_linea():
    """(precio - costo) x cantidad; nulo si la línea no tiene costo cargado (no se cuenta en la utilidad)."""
    return como_dinero(F('cantidad') * (F('precio_unitario') - F('costo_unitario')))


def utilidad(r, reembolsado=CERO):
    """Utilidad bruta del período: productos vendidos menos su costo, menos los reembolsos por daño pagados.

    Solo cuenta las líneas con costo (precio de compra) cargado; `lineas_sin_costo` dice cuántas quedaron fuera.
    El margen es sobre lo vendido en esas líneas (sin el envío).
    """
    con_costo = Q(costo_unitario__isnull=False)
    datos = DetalleVenta.objects.filter(venta__in=ventas_validas(r)).aggregate(
        vendido=Coalesce(Sum(subtotal_linea(), filter=con_costo), Value(CERO)),
        ganancia=Coalesce(Sum(utilidad_linea()), Value(CERO)),
        sin_costo=Count('id', filter=~con_costo),
    )
    bruta = datos['ganancia'] - reembolsado
    return {
        'utilidad_bruta': bruta,
        'margen_bruto': (bruta * 100 / datos['vendido']).quantize(Decimal('0.1')) if datos['vendido'] else None,
        'lineas_sin_costo': datos['sin_costo'],
    }


def alertas_stock():
    """Stock en o bajo el mínimo en almacenes activos (misma regla que el contador del panel)."""
    return ControlProducto.objects.filter(stock_actual__lte=F('stock_minimo'), almacen__activo=True)


def suma_unidades(qs, campo='cantidad'):
    return qs.aggregate(n=Coalesce(Sum(campo), 0))['n']


def variacion(actual, anterior):
    """Variación porcentual respecto al período anterior (None si antes no hubo nada)."""
    if not anterior:
        return None
    return (Decimal(actual - anterior) / Decimal(anterior) * 100).quantize(Decimal('0.1'))


# ---------------------------------------------------------------- Dashboard

def resumen(r):
    expirar_vencidas()  # que el contador de devoluciones por revisar no incluya las ya vencidas
    brutas, devuelto, cantidad, devoluciones = totales_ventas(r)
    brutas_ant, devuelto_ant, cantidad_ant, _ = totales_ventas(r.anterior())
    return {
        'desde': r.desde,
        'hasta': r.hasta,
        'total_ventas': brutas - devuelto,
        'ventas_brutas': brutas,
        'reembolsado': devuelto,
        'cantidad_reembolsos': devoluciones,
        'cantidad_ventas': cantidad,
        # Lo que gasta en promedio cada cliente por pedido (sobre la venta completa)
        'ticket_promedio': (brutas / cantidad).quantize(CERO) if cantidad else CERO,
        'variacion_total': variacion(brutas - devuelto, brutas_ant - devuelto_ant),
        'variacion_cantidad': variacion(cantidad, cantidad_ant),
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
        'productos_stock_bajo': alertas_stock().count(),
        'devoluciones_por_revisar': Devolucion.objects.filter(estado=Devolucion.Estado.SOLICITADA).count(),
        **utilidad(r, devuelto),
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


def serie_por_periodo(qs, campo_fecha, r, agrupacion, total='monto_total'):
    """Serie lista para graficar: incluye los períodos sin movimiento (en cero)."""
    filas = (
        qs.annotate(periodo=TRUNC[agrupacion](campo_fecha))
        .values('periodo')
        .annotate(total=Sum(total), cantidad=Count('id'))
    )
    por_periodo = {fila['periodo'].date(): fila for fila in filas}
    serie, actual = [], _inicio_periodo(r.desde, agrupacion)
    while actual <= r.hasta:
        fila = por_periodo.get(actual, {})
        serie.append({'periodo': actual, 'total': fila.get('total') or CERO, 'cantidad': fila.get('cantidad') or 0})
        actual = _siguiente_periodo(actual, agrupacion)
    return serie


def ventas_por_periodo(r, agrupacion='DIA'):
    """Ventas netas por período: lo vendido menos los reembolsos por daño pagados en ese período."""
    serie = serie_por_periodo(ventas_validas(r), 'fecha_venta', r, agrupacion)
    devuelto = serie_por_periodo(reembolsos(r), 'fecha_resolucion', r, agrupacion, total='monto_reembolso')
    for punto, reembolso in zip(serie, devuelto):
        punto['total'] -= reembolso['total']
    return serie


def productos_mas_vendidos(r, limite=10):
    filas = (
        DetalleVenta.objects.filter(venta__in=ventas_validas(r))
        .values('control__producto_id')
        # El alias no puede llamarse 'cantidad': taparía la columna que usa subtotal_linea()
        .annotate(unidades=Sum('cantidad'), total=Sum(subtotal_linea()), ganancia=Sum(utilidad_linea()))
        .order_by('-unidades', '-total')[:limite]
    )
    productos = Producto.objects.in_bulk([f['control__producto_id'] for f in filas])
    return [
        {'producto': productos[f['control__producto_id']], 'cantidad': f['unidades'], 'total': f['total'], 'utilidad': f['ganancia']}
        for f in filas
    ]


def ventas_por_categoria(r):
    filas = (
        DetalleVenta.objects.filter(venta__in=ventas_validas(r))
        .values(nombre=F('control__producto__categoria__nombre'))
        .annotate(unidades=Sum('cantidad'), total=Sum(subtotal_linea()))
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
