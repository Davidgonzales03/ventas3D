from django.db import transaction
from django.utils import timezone

from apps.core.archivos import validar_comprobante
from apps.core.choices import MetodoPago
from apps.core.errors import ErrorNegocio
from apps.usuarios.models import Cliente
from apps.ventas.models import NotaVenta, Preventa
from apps.ventas.services import fecha_limite_pago, tiene_pago_en_revision

from .models import Pago


def _documento(venta_id=None, preventa_id=None, cliente=None):
    """Pedido o preventa a pagar (exactamente uno), bloqueado para actualizar su estado."""
    if bool(venta_id) == bool(preventa_id):
        raise ErrorNegocio('Indica el pedido o la preventa que se paga (solo uno).')
    modelo, pk = (NotaVenta, venta_id) if venta_id else (Preventa, preventa_id)
    qs = modelo.objects.select_for_update().filter(pk=pk)
    if cliente is not None:
        qs = qs.filter(cliente=cliente)
    documento = qs.first()
    if documento is None:
        raise ErrorNegocio('El pedido no existe.' if modelo is NotaVenta else 'La preventa no existe.')
    return documento


def _filtro_documento(documento):
    return {'venta': documento} if isinstance(documento, NotaVenta) else {'preventa': documento}


def _esta_pendiente_de_pago(documento):
    if isinstance(documento, NotaVenta):
        return documento.estado != NotaVenta.Estado.CANCELADA and documento.estado_pago == NotaVenta.EstadoPago.PENDIENTE
    return documento.estado == Preventa.Estado.PENDIENTE_PAGO


def _exigir_pendiente(documento):
    if not _esta_pendiente_de_pago(documento):
        if isinstance(documento, NotaVenta) and documento.estado == NotaVenta.Estado.CANCELADA:
            raise ErrorNegocio(f'El pedido {documento.codigo} está cancelado.')
        raise ErrorNegocio(f'{documento.codigo} no tiene pagos pendientes.')


def confirmar(pago, usuario=None, documento=None):
    """Único punto donde un pago pasa a VERIFICADO (manual hoy, callback de Libélula mañana).

    El pedido queda pagado (y confirmado si estaba pendiente); la preventa queda confirmada.
    `documento` es el pedido o preventa ya bloqueado, si quien llama lo tiene.
    """
    documento = documento or pago.venta or pago.preventa
    pago.estado = Pago.Estado.VERIFICADO
    pago.fecha_verificacion = timezone.now()
    pago.usuario = usuario
    pago.save()
    if isinstance(documento, NotaVenta):
        documento.estado_pago = NotaVenta.EstadoPago.PAGADO
        if documento.estado == NotaVenta.Estado.PENDIENTE:
            documento.estado = NotaVenta.Estado.CONFIRMADA
        documento.save(update_fields=['estado', 'estado_pago', 'actualizado_en'])
    else:
        documento.estado = Preventa.Estado.CONFIRMADA
        documento.save(update_fields=['estado', 'actualizado_en'])
    return pago


# ---------------------------------------------------------------- Cliente: comprobante QR

@transaction.atomic
def enviar_comprobante(usuario, comprobante, venta_id=None, preventa_id=None, referencia_bancaria=''):
    try:
        cliente = usuario.cliente
    except Cliente.DoesNotExist:
        raise ErrorNegocio('Solo los clientes pueden enviar comprobantes.') from None
    documento = _documento(venta_id, preventa_id, cliente)
    _exigir_pendiente(documento)
    if documento.metodo_pago != MetodoPago.QR:
        raise ErrorNegocio(f'{documento.codigo} se paga en efectivo al retirar o al recibir el pedido.')
    limite = fecha_limite_pago(documento)
    if limite is not None and limite < timezone.now():
        raise ErrorNegocio('El plazo para pagar venció. Vuelve a realizar tu pedido.')
    if tiene_pago_en_revision(documento):
        raise ErrorNegocio('Ya enviaste un comprobante y está en revisión.')
    validar_comprobante(comprobante)
    return Pago.objects.create(
        **_filtro_documento(documento),
        monto=documento.monto_total,
        metodo=MetodoPago.QR,
        comprobante=comprobante,
        referencia_bancaria=(referencia_bancaria or '').strip(),
        estado=Pago.Estado.PENDIENTE,
    )


# ---------------------------------------------------------------- Panel: verificación y efectivo

def _pago_bloqueado(pago_id):
    pago = Pago.objects.select_for_update().filter(pk=pago_id).first()
    if pago is None:
        raise ErrorNegocio('El pago no existe.')
    if pago.estado != Pago.Estado.PENDIENTE:
        raise ErrorNegocio(f'Este pago ya fue {pago.get_estado_display().lower()}.')
    return pago


@transaction.atomic
def verificar_pago(usuario, pago_id):
    pago = _pago_bloqueado(pago_id)
    documento = _documento(pago.venta_id, pago.preventa_id)
    if not _esta_pendiente_de_pago(documento):
        raise ErrorNegocio(f'{documento.codigo} ya no espera este pago ({documento.get_estado_display().lower()}). Recházalo.')
    return confirmar(pago, usuario, documento)


@transaction.atomic
def rechazar_pago(usuario, pago_id, motivo):
    motivo = (motivo or '').strip()
    if not motivo:
        raise ErrorNegocio('Indica el motivo del rechazo para que el cliente pueda corregirlo.')
    pago = _pago_bloqueado(pago_id)
    pago.estado = Pago.Estado.RECHAZADO
    pago.fecha_verificacion = timezone.now()
    pago.observacion = motivo[:255]
    pago.usuario = usuario
    pago.save()
    return pago


@transaction.atomic
def registrar_pago_efectivo(usuario, venta_id=None, preventa_id=None, observacion=''):
    """Cobro en efectivo (al retirar en tienda o contra entrega): queda verificado al registrarlo."""
    documento = _documento(venta_id, preventa_id)
    _exigir_pendiente(documento)
    if tiene_pago_en_revision(documento):
        raise ErrorNegocio('Hay un comprobante QR en revisión para este documento: verifícalo o recházalo primero.')
    pago = Pago.objects.create(
        **_filtro_documento(documento),
        monto=documento.monto_total,
        metodo=MetodoPago.EFECTIVO,
        observacion=(observacion or '').strip()[:255],
        estado=Pago.Estado.PENDIENTE,
    )
    return confirmar(pago, usuario, documento)
