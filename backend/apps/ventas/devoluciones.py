"""Devolución de productos que llegaron dañados.

1. El cliente la pide desde "Mi cuenta" dentro del plazo (48 h desde la entrega): elige qué productos y cuántas
   unidades llegaron dañadas y sube una foto del daño.
2. Solo esos productos vuelven a la tienda, dentro de DIAS_PARA_DEVOLVER días:
   - Retiro en tienda o delivery en la ciudad: el cliente los trae y recibe el reembolso en EFECTIVO.
   - Envío a otro departamento: el cliente los manda por flota "por pagar" (el flete lo paga la tienda), informa
     la guía del envío y recibe el reembolso por QR, en el QR de cobro que subió al reportar.
3. Al llegar y confirmarse el daño, se reembolsa y la devolución queda REEMBOLSADA; si no corresponde, se rechaza.
   Si vence el plazo sin que lleguen (o, desde otro departamento, sin que el cliente informe el envío), VENCE sola.

Se reembolsa un porcentaje del precio pagado por los productos dañados; el envío del pedido no se reembolsa.
El producto dañado no vuelve al stock: pasa a "Productos dañados" (productos_daniados.py), donde se reclama al
proveedor, se repara (y entonces sí vuelve al stock) o se desecha.
"""

from datetime import timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.core.archivos import validar_comprobante, validar_imagen
from apps.core.choices import TipoEntrega
from apps.core.errors import ErrorNegocio

from . import productos_daniados
from .models import DetalleDevolucion, Devolucion, NotaVenta
from .services import cliente_de, venta_bloqueada

CENTAVO = Decimal('0.01')
MOTIVO_VENCIMIENTO = 'Los productos no llegaron a la tienda dentro del plazo para devolverlos.'


def horas_para_reportar():
    return settings.VENTAS['HORAS_PARA_REPORTAR_DANIO']


def dias_para_devolver():
    return settings.VENTAS['DIAS_PARA_DEVOLVER']


def porcentaje_reembolso():
    return Decimal(settings.VENTAS['PORCENTAJE_REEMBOLSO_DANIO']).quantize(CENTAVO)


def calcular_reembolso(subtotal, porcentaje):
    return (subtotal * porcentaje / 100).quantize(CENTAVO, rounding=ROUND_HALF_UP)


def metodo_para(venta):
    """Desde otro departamento no se puede venir a la tienda por el efectivo: se reembolsa por QR."""
    entrega = getattr(venta, 'entrega', None)
    if entrega is not None and entrega.tipo_entrega == TipoEntrega.ENVIO_DEPARTAMENTAL:
        return Devolucion.MetodoReembolso.QR
    return Devolucion.MetodoReembolso.EFECTIVO


def plazo_para_reportar(venta):
    """Hasta cuándo el cliente puede reportar un daño (None si el pedido aún no se entregó)."""
    if venta.estado != NotaVenta.Estado.ENTREGADA:
        return None
    entrega = getattr(venta, 'entrega', None)
    if entrega is None or entrega.fecha_entrega is None:
        return None
    return entrega.fecha_entrega + timedelta(hours=horas_para_reportar())


def puede_reportar(venta):
    plazo = plazo_para_reportar(venta)
    return (
        plazo is not None
        and timezone.now() <= plazo
        and venta.estado_pago == NotaVenta.EstadoPago.PAGADO
        and not Devolucion.objects.filter(venta=venta).exists()
    )


def _vencida_por_plazo(devolucion):
    return (
        devolucion.estado == Devolucion.Estado.SOLICITADA
        and devolucion.fecha_envio_cliente is None
        and timezone.now() > devolucion.fecha_limite
    )


def expirar_vencidas():
    """Vence las devoluciones cuyos productos no llegaron (ni se informó su envío) dentro del plazo.

    Se ejecuta al consultar devoluciones y con `python manage.py expirar_pedidos` (programable).
    """
    return Devolucion.objects.filter(
        estado=Devolucion.Estado.SOLICITADA, fecha_envio_cliente__isnull=True, fecha_limite__lt=timezone.now()
    ).update(
        estado=Devolucion.Estado.VENCIDA, respuesta=MOTIVO_VENCIMIENTO, fecha_resolucion=timezone.now(),
        actualizado_en=timezone.now(),
    )


# ---------------------------------------------------------------- Cliente

def _lineas_validas(venta, lineas):
    """[{detalle_id, cantidad}] -> [(DetalleVenta, cantidad)], solo productos de esta venta y sin pasar lo comprado."""
    if not lineas:
        raise ErrorNegocio('Elige qué productos llegaron dañados.')
    detalles = {str(d.pk): d for d in venta.detalles.select_related('control__producto')}
    elegidas, vistos = [], set()
    for linea in lineas:
        clave = str(linea['detalle_id'])
        detalle = detalles.get(clave)
        if detalle is None:
            raise ErrorNegocio('Uno de los productos elegidos no es de este pedido.')
        if clave in vistos:
            raise ErrorNegocio(f'Elegiste "{detalle.control.producto.nombre}" dos veces.')
        vistos.add(clave)
        cantidad = linea['cantidad']
        if cantidad < 1 or cantidad > detalle.cantidad:
            raise ErrorNegocio(
                f'De "{detalle.control.producto.nombre}" compraste {detalle.cantidad}: '
                f'indica entre 1 y {detalle.cantidad} unidades dañadas.'
            )
        elegidas.append((detalle, cantidad))
    return elegidas


@transaction.atomic
def solicitar(usuario, venta_id, motivo, foto, lineas, qr_cobro=None):
    venta = venta_bloqueada(venta_id, cliente=cliente_de(usuario))
    if Devolucion.objects.filter(venta=venta).exists():
        raise ErrorNegocio('Ya reportaste un daño para este pedido. Puedes ver cómo va en el detalle del pedido.')
    if venta.estado != NotaVenta.Estado.ENTREGADA or venta.estado_pago != NotaVenta.EstadoPago.PAGADO:
        raise ErrorNegocio('Solo se puede reportar un daño en un pedido pagado que ya recibiste.')
    plazo = plazo_para_reportar(venta)
    if plazo is None or timezone.now() > plazo:
        raise ErrorNegocio(f'El plazo para reportar un producto dañado es de {horas_para_reportar()} horas desde la entrega y ya venció.')
    elegidas = _lineas_validas(venta, lineas)
    motivo = (motivo or '').strip()
    if len(motivo) < 10:
        raise ErrorNegocio('Cuéntanos qué daño tiene el producto (al menos 10 caracteres).')
    if not foto:
        raise ErrorNegocio('Adjunta una foto donde se vea el daño.')
    validar_imagen(foto, 'La foto del daño')
    metodo = metodo_para(venta)
    if metodo == Devolucion.MetodoReembolso.QR:
        if not qr_cobro:
            raise ErrorNegocio('Sube el QR de tu cuenta donde quieres recibir el reembolso.')
        validar_imagen(qr_cobro, 'El QR de cobro')
    else:
        qr_cobro = None  # En la ciudad se reembolsa en efectivo al traer el producto

    porcentaje = porcentaje_reembolso()
    subtotal = sum((detalle.precio_unitario * cantidad for detalle, cantidad in elegidas), Decimal('0'))
    devolucion = Devolucion.objects.create(
        venta=venta,
        motivo=motivo[:500],
        foto_danio=foto,
        porcentaje_reembolso=porcentaje,
        monto_reembolso=calcular_reembolso(subtotal, porcentaje),
        metodo_reembolso=metodo,
        qr_cobro=qr_cobro,
        fecha_limite=timezone.now() + timedelta(days=dias_para_devolver()),
    )
    DetalleDevolucion.objects.bulk_create([
        DetalleDevolucion(devolucion=devolucion, detalle_venta=detalle, cantidad=cantidad, precio_unitario=detalle.precio_unitario)
        for detalle, cantidad in elegidas
    ])
    return devolucion


def _devolucion_bloqueada(devolucion_id, **filtros):
    devolucion = (
        Devolucion.objects.select_for_update(of=('self',)).select_related('venta')
        .filter(pk=devolucion_id, **filtros).first()
    )
    if devolucion is None:
        raise ErrorNegocio('La devolución no existe.')
    return devolucion


def _exigir_estado(devolucion, estado, accion):
    if devolucion.estado != estado:
        raise ErrorNegocio(f'No se puede {accion}: la devolución está {devolucion.get_estado_display().lower()}.')


def _exigir_vigente(devolucion, accion):
    _exigir_estado(devolucion, Devolucion.Estado.SOLICITADA, accion)
    if _vencida_por_plazo(devolucion):
        raise ErrorNegocio(f'No se puede {accion}: venció el plazo para devolver los productos.')


@transaction.atomic
def informar_envio(usuario, devolucion_id, guia):
    """Desde otro departamento: el cliente avisa con qué flota y guía mandó los productos (detiene el vencimiento)."""
    devolucion = _devolucion_bloqueada(devolucion_id, venta__cliente=cliente_de(usuario))
    if devolucion.metodo_reembolso != Devolucion.MetodoReembolso.QR:
        raise ErrorNegocio('Trae los productos dañados a la tienda: ahí recibes el reembolso en efectivo.')
    _exigir_vigente(devolucion, 'informar el envío')
    guia = (guia or '').strip()
    if len(guia) < 3:
        raise ErrorNegocio('Indica la flota y el número de encomienda con que lo enviaste.')
    devolucion.guia_envio = guia[:120]
    devolucion.fecha_envio_cliente = devolucion.fecha_envio_cliente or timezone.now()
    devolucion.save(update_fields=['guia_envio', 'fecha_envio_cliente', 'actualizado_en'])
    return devolucion


# ---------------------------------------------------------------- Tienda

def _monto_flete(costo_flete):
    if costo_flete is None:
        return None
    if costo_flete < 0:
        raise ErrorNegocio('El costo del flete no puede ser negativo.')
    return Decimal(costo_flete).quantize(CENTAVO)


@transaction.atomic
def reembolsar(usuario, devolucion_id, observacion, comprobante=None, costo_flete=None):
    """Los productos dañados llegaron a la tienda y se confirmó el daño: se reembolsa al cliente.

    Efectivo: se le entrega en la tienda. QR: se le paga en su QR de cobro y se adjunta el comprobante;
    también se anota el flete del envío de vuelta que pagó la tienda.
    """
    observacion = (observacion or '').strip()
    if not observacion:
        raise ErrorNegocio('Anota en qué estado llegó el producto (queda como respaldo del reembolso).')
    devolucion = _devolucion_bloqueada(devolucion_id)
    _exigir_vigente(devolucion, 'reembolsar')
    if devolucion.metodo_reembolso == Devolucion.MetodoReembolso.QR:
        if not comprobante:
            raise ErrorNegocio('Adjunta el comprobante del pago por QR al cliente.')
        validar_comprobante(comprobante)
        devolucion.comprobante_reembolso = comprobante
        devolucion.costo_flete = _monto_flete(costo_flete)
    elif comprobante or costo_flete is not None:
        raise ErrorNegocio('Esta devolución se reembolsa en efectivo en la tienda: no lleva comprobante ni flete.')
    devolucion.estado = Devolucion.Estado.REEMBOLSADA
    devolucion.respuesta = observacion[:255]
    devolucion.fecha_resolucion = timezone.now()
    devolucion.usuario = usuario
    devolucion.save()
    # Los productos que llegaron pasan a "Productos dañados" para decidir su destino
    productos_daniados.registrar_de_devolucion(devolucion)
    return devolucion


@transaction.atomic
def rechazar(usuario, devolucion_id, motivo):
    motivo = (motivo or '').strip()
    if not motivo:
        raise ErrorNegocio('Indica el motivo del rechazo: el cliente lo verá en su pedido.')
    devolucion = _devolucion_bloqueada(devolucion_id)
    _exigir_vigente(devolucion, 'rechazar')
    devolucion.estado = Devolucion.Estado.RECHAZADA
    devolucion.respuesta = motivo[:255]
    devolucion.fecha_resolucion = timezone.now()
    devolucion.usuario = usuario
    devolucion.save()
    return devolucion
