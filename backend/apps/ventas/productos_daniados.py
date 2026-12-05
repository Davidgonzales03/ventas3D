"""Productos dañados que volvieron a la tienda por devoluciones reembolsadas.

Entran solos al reembolsar una devolución (PENDIENTE). Desde el panel se decide su destino:
- EN_GARANTIA: se reclama al proveedor. Después puede volver REPARADO (lo cambió o arregló) o DESECHADO.
- REPARADO: vuelve al stock vendible con un ingreso de inventario registrado (queda en el historial).
- DESECHADO: se da de baja; su costo es la pérdida por daños.
No suman al stock mientras no se reparen: ya se descontaron al venderlos.
"""

from decimal import Decimal

from django.db import transaction
from django.db.models import Count, DecimalField, ExpressionWrapper, F, Q, Sum, Value
from django.db.models.functions import Coalesce
from django.utils import timezone

from apps.compras.models import Proveedor
from apps.core.errors import ErrorNegocio
from apps.inventario import services as inventario
from apps.inventario.models import Almacen

from .models import ProductoDaniado

TRANSICIONES = {
    ProductoDaniado.Estado.PENDIENTE: {
        ProductoDaniado.Estado.EN_GARANTIA, ProductoDaniado.Estado.REPARADO, ProductoDaniado.Estado.DESECHADO,
    },
    ProductoDaniado.Estado.EN_GARANTIA: {ProductoDaniado.Estado.REPARADO, ProductoDaniado.Estado.DESECHADO},
}


def registrar_de_devolucion(devolucion):
    """Al reembolsar: cada producto devuelto entra como PENDIENTE, con su costo para medir la pérdida."""
    for detalle in devolucion.detalles.select_related('detalle_venta__control__producto'):
        producto = detalle.detalle_venta.control.producto
        ProductoDaniado.objects.get_or_create(
            detalle_devolucion=detalle,
            defaults={'producto': producto, 'cantidad': detalle.cantidad, 'costo_unitario': producto.precio_compra},
        )


def _bloqueado(producto_daniado_id):
    pd = (
        ProductoDaniado.objects.select_for_update(of=('self',))
        .select_related('producto', 'detalle_devolucion__devolucion__venta')
        .filter(pk=producto_daniado_id).first()
    )
    if pd is None:
        raise ErrorNegocio('El producto dañado no existe.')
    return pd


def _cambiar(pd, nuevo, usuario, observacion):
    if nuevo not in TRANSICIONES.get(ProductoDaniado.Estado(pd.estado), set()):
        raise ErrorNegocio(f'No se puede pasar de "{pd.get_estado_display()}" a "{ProductoDaniado.Estado(nuevo).label}".')
    pd.estado = nuevo
    pd.observacion = (observacion or '').strip()[:255]
    pd.usuario = usuario
    if nuevo in (ProductoDaniado.Estado.REPARADO, ProductoDaniado.Estado.DESECHADO):
        pd.fecha_resolucion = timezone.now()


@transaction.atomic
def enviar_a_garantia(usuario, producto_daniado_id, proveedor_id, observacion=''):
    pd = _bloqueado(producto_daniado_id)
    proveedor = Proveedor.objects.filter(pk=proveedor_id, activo=True).first()
    if proveedor is None:
        raise ErrorNegocio('Elige un proveedor activo para reclamar la garantía.')
    _cambiar(pd, ProductoDaniado.Estado.EN_GARANTIA, usuario, observacion)
    pd.proveedor = proveedor
    pd.save()
    return pd


@transaction.atomic
def marcar_reparado(usuario, producto_daniado_id, almacen_id, observacion=''):
    """Vuelve al stock vendible del almacén elegido, con un ingreso de inventario que lo respalda."""
    pd = _bloqueado(producto_daniado_id)
    _cambiar(pd, ProductoDaniado.Estado.REPARADO, usuario, observacion)
    if not Almacen.objects.filter(pk=almacen_id, activo=True).exists():
        raise ErrorNegocio('Elige un almacén activo para guardar el producto reparado.')
    codigo = pd.detalle_devolucion.devolucion.venta.codigo
    pd.ingreso = inventario.crear_ingreso(usuario, {
        'motivo': f'Reparado: producto devuelto del pedido {codigo}'[:150],
        'observacion': pd.observacion,
        'detalles': [{'producto_id': pd.producto_id, 'almacen_id': almacen_id, 'cantidad': pd.cantidad}],
    })
    pd.save()
    return pd


@transaction.atomic
def desechar(usuario, producto_daniado_id, motivo):
    if not (motivo or '').strip():
        raise ErrorNegocio('Indica por qué se desecha (queda como respaldo de la pérdida).')
    pd = _bloqueado(producto_daniado_id)
    _cambiar(pd, ProductoDaniado.Estado.DESECHADO, usuario, motivo)
    pd.save()
    return pd


def resumen():
    """Cuántos hay en cada estado y cuánto valen (a precio de compra)."""
    dinero = DecimalField(max_digits=14, decimal_places=2)
    cero = Value(Decimal('0.00'), output_field=dinero)
    valor = ExpressionWrapper(F('cantidad') * Coalesce(F('costo_unitario'), cero), output_field=dinero)
    Estado = ProductoDaniado.Estado
    en_espera = Q(estado__in=[Estado.PENDIENTE, Estado.EN_GARANTIA])
    return ProductoDaniado.objects.aggregate(
        pendientes=Count('id', filter=Q(estado=Estado.PENDIENTE)),
        en_garantia=Count('id', filter=Q(estado=Estado.EN_GARANTIA)),
        reparados=Count('id', filter=Q(estado=Estado.REPARADO)),
        desechados=Count('id', filter=Q(estado=Estado.DESECHADO)),
        valor_en_espera=Coalesce(Sum(valor, filter=en_espera), cero),
        valor_perdido=Coalesce(Sum(valor, filter=Q(estado=Estado.DESECHADO)), cero),
    )
