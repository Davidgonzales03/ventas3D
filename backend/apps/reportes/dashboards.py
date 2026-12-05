"""Dashboards por área: inventario, entregas, compras y clientes y pagos.

Usan el mismo rango de fechas y las mismas reglas que los reportes de ventas (ver services.py).
"""

from decimal import Decimal

from django.db.models import Avg, Count, DurationField, ExpressionWrapper, F, Q, Sum, Value
from django.db.models.functions import Coalesce
from django.utils import timezone

from apps.catalogo.models import Producto
from apps.compras.models import DetalleCompra, NotaCompra
from apps.core.choices import Departamento, EstadoMovimiento, TipoEntrega
from apps.entregas.models import Entrega
from apps.entregas.services import es_supervisor
from apps.inventario.models import ControlProducto, DetalleEgreso, DetalleIngreso
from apps.pagos.models import Pago
from apps.usuarios.models import Cliente
from apps.ventas.models import DetalleVenta, NotaVenta

from .services import (
    CERO,
    alertas_stock,
    como_dinero,
    compras_por_proveedor,
    ingresos_por_metodo,
    reembolsos,
    serie_por_periodo,
    subtotal_linea,
    suma_unidades,
    totales_ventas,
    variacion,
    ventas_por_periodo,
    ventas_validas,
)


# ---------------------------------------------------------------- Dashboard de inventario

def inventario(r):
    """Foto actual del stock (almacenes activos) y movimientos de unidades del período."""
    controles = ControlProducto.objects.filter(almacen__activo=True)
    valores = controles.aggregate(
        unidades=Coalesce(Sum('stock_actual'), 0),
        valor_venta=Coalesce(Sum(como_dinero(F('stock_actual') * F('producto__precio_venta'))), Value(CERO)),
        valor_costo=Coalesce(Sum(como_dinero(F('stock_actual') * F('producto__precio_compra'))), Value(CERO)),
        sin_costo=Count('producto', distinct=True, filter=Q(stock_actual__gt=0, producto__precio_compra__isnull=True)),
    )
    agotados = (
        Producto.objects.filter(estado=Producto.Estado.ACTIVO, es_preventa=False)
        .annotate(stock=Coalesce(Sum('controles__stock_actual', filter=Q(controles__almacen__activo=True)), 0))
        .filter(stock=0)
        .count()
    )
    vendidos = DetalleVenta.objects.filter(venta__in=ventas_validas(r))
    # Stock inmóvil: hay unidades pero no se vendió ninguna en el período
    inmovil = controles.filter(stock_actual__gt=0).exclude(producto__in=vendidos.values('control__producto'))
    datos_inmovil = inmovil.aggregate(
        productos=Count('producto', distinct=True),
        valor=Coalesce(Sum(como_dinero(F('stock_actual') * F('producto__precio_venta'))), Value(CERO)),
    )

    def movidas(modelo, documento):
        return suma_unidades(modelo.objects.filter(**{
            f'{documento}__estado': EstadoMovimiento.REGISTRADO,
            f'{documento}__fecha__gte': r.inicio,
            f'{documento}__fecha__lt': r.fin,
        }))

    por_categoria = (
        controles.filter(stock_actual__gt=0)
        .values(nombre=F('producto__categoria__nombre'))
        .annotate(unidades=Sum('stock_actual'), total=Sum(como_dinero(F('stock_actual') * F('producto__precio_venta'))))
        .order_by('-total')
    )
    alertas = alertas_stock().select_related('producto', 'almacen').order_by('stock_actual', 'producto__nombre')
    return {
        'unidades_en_stock': valores['unidades'],
        'valor_venta': valores['valor_venta'],
        'valor_costo': valores['valor_costo'],
        'productos_sin_costo': valores['sin_costo'],
        'productos_activos': Producto.objects.filter(estado=Producto.Estado.ACTIVO).count(),
        'productos_agotados': agotados,
        'productos_stock_bajo': alertas.count(),
        'productos_inmoviles': datos_inmovil['productos'],
        'valor_inmovil': datos_inmovil['valor'],
        'unidades_compradas': movidas(DetalleCompra, 'compra'),
        'unidades_ingresadas': movidas(DetalleIngreso, 'ingreso'),
        'unidades_vendidas': suma_unidades(vendidos),
        'unidades_egresadas': movidas(DetalleEgreso, 'egreso'),
        'stock_por_categoria': [{'nombre': f['nombre'], 'cantidad': f['unidades'], 'total': f['total']} for f in por_categoria],
        'alertas': list(alertas[:8]),
    }


# ---------------------------------------------------------------- Dashboard de entregas

def _horas(duracion):
    return Decimal(duracion.total_seconds() / 3600).quantize(Decimal('0.1')) if duracion else None


def entregas(r, usuario, agrupacion='DIA'):
    """Supervisores ven todas las entregas; un repartidor, solo las que tiene asignadas."""
    qs = Entrega.objects.all()
    if not es_supervisor(usuario):
        qs = qs.filter(repartidor=usuario)
    abiertas = qs.exclude(estado__in=[Entrega.Estado.ENTREGADO, Entrega.Estado.CANCELADO])
    por_estado = dict(abiertas.values_list('estado').annotate(n=Count('id')))
    entregadas = qs.filter(estado=Entrega.Estado.ENTREGADO, fecha_entrega__gte=r.inicio, fecha_entrega__lt=r.fin)
    # Desde que se hizo el pedido hasta que el cliente lo recibió (o lo retiró)
    demora = ExpressionWrapper(F('fecha_entrega') - F('venta__fecha_venta'), output_field=DurationField())
    con_fecha = entregadas.filter(fecha_estimada__isnull=False)
    total_con_fecha = con_fecha.count()
    a_tiempo = con_fecha.filter(fecha_entrega__date__lte=F('fecha_estimada')).count()
    por_tipo = entregadas.values('tipo_entrega').annotate(cantidad=Count('id'), demora=Avg(demora)).order_by('-cantidad')
    por_repartidor = (
        entregadas.filter(repartidor__isnull=False)
        .values(nombre=F('repartidor__nombre_completo'))
        .annotate(cantidad=Count('id'), total=Sum('venta__monto_total'))
        .order_by('-cantidad', 'nombre')
    )
    return {
        'pendientes': por_estado.get(Entrega.Estado.PENDIENTE, 0),
        'en_preparacion': por_estado.get(Entrega.Estado.EN_PREPARACION, 0),
        'listas_para_retiro': por_estado.get(Entrega.Estado.LISTO_PARA_RETIRO, 0),
        'en_camino': por_estado.get(Entrega.Estado.DESPACHADO, 0),
        'sin_repartidor': abiertas.filter(
            tipo_entrega=TipoEntrega.DOMICILIO_CIUDAD, repartidor__isnull=True,
            estado__in=[Entrega.Estado.PENDIENTE, Entrega.Estado.EN_PREPARACION],
        ).count(),
        'atrasadas': abiertas.filter(fecha_estimada__lt=timezone.localdate()).count(),
        'entregadas': entregadas.count(),
        'canceladas': qs.filter(
            estado=Entrega.Estado.CANCELADO, venta__fecha_anulacion__gte=r.inicio, venta__fecha_anulacion__lt=r.fin
        ).count(),
        'porcentaje_a_tiempo': (
            (Decimal(a_tiempo * 100) / total_con_fecha).quantize(Decimal('0.1')) if total_con_fecha else None
        ),
        'horas_promedio': _horas(entregadas.aggregate(d=Avg(demora))['d']),
        'por_tipo': [
            {'tipo_entrega': f['tipo_entrega'], 'cantidad': f['cantidad'], 'horas_promedio': _horas(f['demora'])}
            for f in por_tipo
        ],
        'por_repartidor': list(por_repartidor),
        'serie': serie_por_periodo(entregadas, 'fecha_entrega', r, agrupacion, total='venta__monto_total'),
    }


# ---------------------------------------------------------------- Dashboard de compras

def compras_validas(r):
    return NotaCompra.objects.filter(estado=EstadoMovimiento.REGISTRADO, fecha__gte=r.inicio, fecha__lt=r.fin)


def compras(r, agrupacion='DIA'):
    def totales(rg):
        datos = compras_validas(rg).aggregate(total=Coalesce(Sum('total'), Value(CERO)), cantidad=Count('id'))
        return datos['total'], datos['cantidad']

    total, cantidad = totales(r)
    total_ant, _ = totales(r.anterior())
    detalles = DetalleCompra.objects.filter(compra__in=compras_validas(r))
    mas_comprados = (
        detalles.values(nombre=F('control__producto__nombre'))
        .annotate(unidades=Sum('cantidad'), total=Sum(subtotal_linea()))
        .order_by('-total', 'nombre')[:5]
    )
    serie_compras = serie_por_periodo(compras_validas(r), 'fecha', r, agrupacion, total='total')
    serie_ventas = ventas_por_periodo(r, agrupacion)
    brutas, devuelto, _, _ = totales_ventas(r)
    return {
        'total_compras': total,
        'cantidad_compras': cantidad,
        'compra_promedio': (total / cantidad).quantize(CERO) if cantidad else CERO,
        'variacion_total': variacion(total, total_ant),
        'unidades_compradas': suma_unidades(detalles),
        'proveedores': compras_validas(r).values('proveedor').distinct().count(),
        'anuladas': NotaCompra.objects.filter(
            estado=EstadoMovimiento.ANULADO, fecha_anulacion__gte=r.inicio, fecha_anulacion__lt=r.fin
        ).count(),
        'total_ventas': brutas - devuelto,
        'serie': [
            {'periodo': c['periodo'], 'compras': c['total'], 'ventas': v['total']}
            for c, v in zip(serie_compras, serie_ventas)
        ],
        'por_proveedor': compras_por_proveedor(r)[:8],
        'mas_comprados': [{'nombre': f['nombre'], 'cantidad': f['unidades'], 'total': f['total']} for f in mas_comprados],
    }


# ---------------------------------------------------------------- Dashboard de clientes y pagos

def _nombre_departamento(clave):
    return Departamento(clave).label if clave else 'Sin entrega'


def clientes(r):
    validas = ventas_validas(r)
    por_cliente = validas.values('cliente').annotate(n=Count('id'))
    anterior = r.anterior()
    nuevos = Cliente.objects.filter(creado_en__gte=r.inicio, creado_en__lt=r.fin).count()
    nuevos_ant = Cliente.objects.filter(creado_en__gte=anterior.inicio, creado_en__lt=anterior.fin).count()
    mejores = (
        validas.values('cliente__nombre', 'cliente__apellido')
        .annotate(cantidad=Count('id'), total=Sum('monto_total'))
        .order_by('-total', 'cliente__apellido')[:5]
    )
    por_departamento = (
        validas.values('entrega__departamento_envio')
        .annotate(cantidad=Count('id'), total=Sum('monto_total'))
        .order_by('-total')
    )
    pagos = (
        Pago.objects.filter(fecha_pago__gte=r.inicio, fecha_pago__lt=r.fin)
        .values('estado')
        .annotate(cantidad=Count('id'), total=Sum('monto'))
        .order_by('-cantidad')
    )
    canceladas = NotaVenta.objects.filter(
        estado=NotaVenta.Estado.CANCELADA, fecha_anulacion__gte=r.inicio, fecha_anulacion__lt=r.fin
    ).aggregate(cantidad=Count('id'), total=Coalesce(Sum('monto_total'), Value(CERO)))
    metodos = ingresos_por_metodo(r)
    return {
        'clientes_total': Cliente.objects.count(),
        'clientes_nuevos': nuevos,
        'variacion_nuevos': variacion(nuevos, nuevos_ant),
        'compradores': por_cliente.count(),
        'recurrentes': por_cliente.filter(n__gte=2).count(),
        'total_cobrado': sum((m['total'] for m in metodos), CERO),
        'reembolsado': reembolsos(r).aggregate(t=Coalesce(Sum('monto_reembolso'), Value(CERO)))['t'],
        'pedidos_cancelados': canceladas['cantidad'],
        'monto_cancelado': canceladas['total'],
        'mejores_clientes': [
            {'nombre': f'{f["cliente__nombre"]} {f["cliente__apellido"]}', 'cantidad': f['cantidad'], 'total': f['total']}
            for f in mejores
        ],
        'por_departamento': [
            {'nombre': _nombre_departamento(f['entrega__departamento_envio']), 'cantidad': f['cantidad'], 'total': f['total']}
            for f in por_departamento
        ],
        'pagos_por_estado': list(pagos),
        'por_metodo': metodos,
    }
