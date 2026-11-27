from dataclasses import dataclass
from datetime import datetime

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group, Permission
from django.db import transaction
from django.utils import timezone

from apps.core.archivos import validar_comprobante, validar_imagen
from apps.core.choices import MetodoPago, TipoEntrega
from apps.core.errors import ErrorNegocio, validar_modelo
from apps.pagos import services as pagos_services
from apps.ventas import services as ventas_services
from apps.ventas.models import NotaVenta

from .models import Entrega

CERRADAS = (Entrega.Estado.ENTREGADO, Entrega.Estado.CANCELADO)


def repartidores():
    """Personal activo con un rol (no protegido) que permite despachar entregas."""
    permiso = Permission.objects.get(content_type__app_label='entregas', codename='despachar_entrega')
    roles = Group.objects.filter(permissions=permiso).exclude(detalle__es_protegido=True)
    return get_user_model().objects.filter(is_active=True, is_staff=True, groups__in=roles).distinct()


def es_supervisor(usuario):
    return usuario.has_perm('entregas.asignar_repartidor')


def _entrega(entrega_id):
    entrega = Entrega.objects.select_related('venta').filter(pk=entrega_id).first()
    if entrega is None:
        raise ErrorNegocio('La entrega no existe.')
    return entrega


def _exigir_responsable(usuario, entrega):
    """Una entrega a domicilio la opera su repartidor (o un supervisor)."""
    if entrega.tipo_entrega == TipoEntrega.DOMICILIO_CIUDAD and not es_supervisor(usuario):
        if entrega.repartidor_id != usuario.pk:
            raise ErrorNegocio('Esta entrega no está asignada a ti.')


@transaction.atomic
def asignar_repartidor(entrega_id, repartidor_id):
    entrega = Entrega.objects.select_for_update().filter(pk=entrega_id).first()
    if entrega is None:
        raise ErrorNegocio('La entrega no existe.')
    if entrega.tipo_entrega != TipoEntrega.DOMICILIO_CIUDAD:
        raise ErrorNegocio('Solo las entregas a domicilio se asignan a un repartidor.')
    if entrega.estado in CERRADAS or entrega.estado == Entrega.Estado.DESPACHADO:
        raise ErrorNegocio(f'No se puede reasignar una entrega {entrega.get_estado_display().lower()}.')
    repartidor = repartidores().filter(pk=repartidor_id).first()
    if repartidor is None:
        raise ErrorNegocio('El usuario indicado no es un repartidor activo.')
    entrega.repartidor = repartidor
    entrega.fecha_asignacion = timezone.now()
    entrega.save(update_fields=['repartidor', 'fecha_asignacion', 'actualizado_en'])
    return entrega


CAMPOS_EDITABLES = ('fecha_estimada', 'observacion', 'empresa_transportadora', 'numero_guia')


@transaction.atomic
def actualizar_entrega(entrega_id, datos):
    entrega = Entrega.objects.select_for_update().filter(pk=entrega_id).first()
    if entrega is None:
        raise ErrorNegocio('La entrega no existe.')
    if entrega.estado in CERRADAS:
        raise ErrorNegocio(f'No se puede editar una entrega {entrega.get_estado_display().lower()}.')
    for campo in CAMPOS_EDITABLES:
        if campo in datos:
            valor = datos[campo]
            setattr(entrega, campo, valor.strip() if isinstance(valor, str) else valor)
    validar_modelo(entrega)
    entrega.save()
    return entrega


@transaction.atomic
def despachar(usuario, entrega_id, foto_paquete=None, empresa_transportadora='', numero_guia='', comprobante_envio=None):
    entrega = _entrega(entrega_id)
    if entrega.tipo_entrega == TipoEntrega.RETIRO_TIENDA:
        raise ErrorNegocio('Un retiro en tienda no se despacha: confirma la entrega cuando el cliente lo recoja.')
    _exigir_responsable(usuario, entrega)
    if entrega.tipo_entrega == TipoEntrega.DOMICILIO_CIUDAD and not entrega.repartidor_id:
        raise ErrorNegocio('Asigna un repartidor antes de despachar.')
    empresa_transportadora = (empresa_transportadora or entrega.empresa_transportadora).strip()
    numero_guia = (numero_guia or entrega.numero_guia).strip()
    if entrega.tipo_entrega == TipoEntrega.ENVIO_DEPARTAMENTAL and not (empresa_transportadora and numero_guia):
        raise ErrorNegocio('Indica la empresa transportadora y el número de guía del envío.')
    if foto_paquete is not None:
        validar_imagen(foto_paquete, 'La foto del paquete')
    if comprobante_envio is not None:
        validar_comprobante(comprobante_envio)

    # El cambio de estado (y sus validaciones) es único para venta y entrega
    ventas_services.cambiar_estado_venta(usuario, entrega.venta_id, NotaVenta.Estado.ENVIADA)
    entrega.refresh_from_db()
    entrega.empresa_transportadora = empresa_transportadora
    entrega.numero_guia = numero_guia
    if foto_paquete is not None:
        entrega.foto_paquete = foto_paquete
    if comprobante_envio is not None:
        entrega.comprobante_envio = comprobante_envio
    entrega.save()
    return entrega


@transaction.atomic
def confirmar_entrega(usuario, entrega_id, evidencia=None, observacion='', cobrar_efectivo=False):
    entrega = _entrega(entrega_id)
    _exigir_responsable(usuario, entrega)
    if entrega.tipo_entrega == TipoEntrega.DOMICILIO_CIUDAD and evidencia is None:
        raise ErrorNegocio('Sube la foto de evidencia de la entrega.')
    if evidencia is not None:
        validar_imagen(evidencia, 'La foto de evidencia')
    if cobrar_efectivo:
        if not usuario.has_perm('pagos.add_pago'):
            raise ErrorNegocio('No tienes permiso para registrar cobros.')
        pagos_services.registrar_pago_efectivo(usuario, venta_id=entrega.venta_id, observacion='Cobrado al entregar.')

    ventas_services.cambiar_estado_venta(usuario, entrega.venta_id, NotaVenta.Estado.ENTREGADA)
    entrega.refresh_from_db()
    if evidencia is not None:
        entrega.evidencia_entrega = evidencia
    if (observacion or '').strip():
        entrega.observacion = observacion.strip()[:255]
    entrega.save()
    return entrega


# ---------------------------------------------------------------- Seguimiento para el cliente

@dataclass
class Paso:
    clave: str
    titulo: str
    completado: bool
    fecha: datetime | None = None


def seguimiento(entrega):
    venta = entrega.venta
    if entrega.estado == Entrega.Estado.CANCELADO:
        return [Paso('RECIBIDO', 'Pedido recibido', True, venta.creado_en),
                Paso('CANCELADO', 'Pedido cancelado', True, venta.fecha_anulacion)]

    estado = entrega.estado
    pagado = venta.estado_pago == NotaVenta.EstadoPago.PAGADO
    preparado = estado != Entrega.Estado.PENDIENTE
    entregado = estado == Entrega.Estado.ENTREGADO
    titulo_pago = 'Pago al recibir' if venta.metodo_pago == MetodoPago.EFECTIVO else 'Pago confirmado'
    pasos = [
        Paso('RECIBIDO', 'Pedido recibido', True, venta.creado_en),
        Paso('PAGO', titulo_pago, pagado),
        Paso('PREPARACION', 'En preparación', preparado),
    ]
    if entrega.tipo_entrega == TipoEntrega.RETIRO_TIENDA:
        pasos.append(Paso('LISTO', 'Listo para retirar en tienda', preparado))
        pasos.append(Paso('ENTREGADO', 'Retirado', entregado, entrega.fecha_entrega))
    else:
        titulo = 'En camino' if entrega.tipo_entrega == TipoEntrega.DOMICILIO_CIUDAD else 'Enviado por transportadora'
        pasos.append(Paso('DESPACHADO', titulo, entrega.fecha_despacho is not None, entrega.fecha_despacho))
        pasos.append(Paso('ENTREGADO', 'Entregado', entregado, entrega.fecha_entrega))
    return pasos
