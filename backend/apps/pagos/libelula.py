"""Pasarela Libélula (libelula.bo): cobro por QR del banco, tarjeta o Tigo Money.

Flujo de compra (pago primero):
1. `iniciar_compra` valida el carrito y la entrega SIN crear el pedido ni apartar stock: guarda una
   IntentoCompra y registra su deuda en Libélula (REGISTRAR DEUDA) con el QR del banco.
2. El cliente paga escaneando el QR (o en la pasarela).
3. `verificar` pregunta a Libélula si la deuda ya se pagó (consultar_deudas/por_identificador) y recién entonces
   crea el pedido o la preventa con su Pago verificado. Se llama desde el aviso de Libélula (pago exitoso), desde
   la página de pago mientras el cliente espera y periódicamente: nunca se confía solo en el aviso, que llega por
   una URL pública.

Los pedidos QR creados antes de este flujo (o sin Libélula) siguen pagándose con `iniciar_pago`.
"""

import json
import logging
import urllib.error
import urllib.request
import uuid
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.core.cache import cache
from django.core.serializers.json import DjangoJSONEncoder
from django.db import transaction
from django.utils import timezone

from apps.core.choices import MetodoPago
from apps.core.errors import ErrorNegocio
from apps.ventas import services as ventas
from apps.ventas.models import NotaVenta
from apps.ventas.services import fecha_limite_pago

from . import services
from .models import DeudaLibelula, IntentoCompra, Pago

logger = logging.getLogger(__name__)

TIEMPO_ESPERA = 20  # segundos
SIN_CONEXION = 'No pudimos comunicarnos con la pasarela de pagos. Inténtalo en unos segundos.'
SEGUNDOS_ENTRE_CONSULTAS = 5


def configurada():
    return bool(settings.LIBELULA['APP_KEY'])


def _url(servicio):
    base = settings.LIBELULA['API_URL'].split('/rest/')[0].rstrip('/')
    return f'{base}/rest/deuda/{servicio}'


def _texto(valor):
    """Libélula a veces devuelve los acentos codificados dos veces ("Ã©xito"): se corrigen si es así."""
    try:
        return valor.encode('latin-1').decode('utf-8')
    except (UnicodeEncodeError, UnicodeDecodeError, AttributeError):
        return valor


def _llamar(servicio, datos):
    pedido = urllib.request.Request(
        _url(servicio),
        data=json.dumps({'appkey': settings.LIBELULA['APP_KEY'], **datos}).encode('utf-8'),
        headers={'Content-Type': 'application/json'},
        method='POST',
    )
    try:
        with urllib.request.urlopen(pedido, timeout=TIEMPO_ESPERA) as respuesta:
            return json.loads(respuesta.read().decode('utf-8'))
    except (urllib.error.URLError, TimeoutError, ValueError) as error:
        logger.warning('Libélula %s no respondió: %s', servicio, error)
        raise ErrorNegocio(SIN_CONEXION) from None


def _lineas(documento):
    """Detalle del cobro agrupado por producto (una venta puede salir de varios almacenes)."""
    if isinstance(documento, IntentoCompra):
        return [
            {'concepto': l['concepto'], 'cantidad': l['cantidad'], 'costo_unitario': float(l['precio']), 'codigo_producto': l['codigo']}
            for l in documento.lineas
        ]
    if isinstance(documento, NotaVenta):
        detalles = documento.detalles.select_related('control__producto')
        pares = [(d.control.producto, d.cantidad, d.precio_unitario) for d in detalles]
    else:
        pares = [(d.producto, d.cantidad, d.precio_unitario) for d in documento.detalles.select_related('producto')]
    lineas = {}
    for producto, cantidad, precio in pares:
        linea = lineas.setdefault(producto.pk, {
            'concepto': producto.nombre[:120], 'cantidad': 0, 'costo_unitario': float(precio), 'codigo_producto': producto.codigo,
        })
        linea['cantidad'] += cantidad
    return list(lineas.values())


def _cliente(usuario):
    try:
        cliente = usuario.cliente
    except AttributeError:
        cliente = None
    if cliente is None:
        raise ErrorNegocio('Solo los clientes pagan sus pedidos.')
    return cliente


def _documento_del_cliente(usuario, venta_id, preventa_id):
    return services._documento(venta_id, preventa_id, cliente=_cliente(usuario))


def _registrar_deuda(*, cliente, descripcion, retorno, lineas, costo_envio, total, vence, vinculo):
    """Registra la deuda en Libélula y la guarda. `vinculo` = {'venta'|'preventa'|'intento': objeto}."""
    identificador = f'EMSERTEC-{uuid.uuid4().hex[:12].upper()}'
    respuesta = _llamar('registrar', {
        'identificador': identificador,
        'email_cliente': cliente.usuario.email,
        'nombre_cliente': cliente.nombre,
        'apellido_cliente': cliente.apellido,
        'numero_documento': cliente.ci or '0',
        'descripcion': descripcion,
        'callback_url': settings.LIBELULA['CALLBACK_URL'] or f'{settings.FRONTEND_URL}/pagos/libelula/pago-exitoso',
        'url_retorno': retorno,
        'moneda': 'BOB',
        'emite_factura': False,
        'valor_envio': float(costo_envio),
        'descripcion_envio': 'Envío' if costo_envio else '',
        'lineas_detalle_deuda': lineas,
        # El cobro vence junto con el plazo para pagar
        **({'fecha_vencimiento': vence.isoformat()} if vence else {}),
    })
    if str(respuesta.get('error')) not in ('0', 'False'):
        logger.warning('Libélula rechazó la deuda %s: %s', identificador, respuesta)
        raise ErrorNegocio(f'La pasarela no aceptó el cobro: {_texto(respuesta.get("mensaje") or "error desconocido")}')

    monto_libelula = Decimal(str(respuesta.get('monto_total', total)))
    if monto_libelula != total:
        logger.error('Libélula calculó %s para %s (esperado %s)', monto_libelula, identificador, total)
        raise ErrorNegocio('La pasarela calculó un monto distinto al de la compra. Comunícate con la tienda.')

    return DeudaLibelula.objects.create(
        identificador=identificador,
        id_transaccion=respuesta.get('id_transaccion') or '',
        url_pasarela=respuesta['url_pasarela_pagos'],
        url_qr=respuesta.get('qr_simple_url') or '',
        monto=total,
        **vinculo,
    )


# ---------------------------------------------------------------- Compra: primero se paga, luego se crea el pedido

def _datos_normalizados(datos):
    """Los datos del checkout como JSON plano (para guardarlos y compararlos)."""
    return json.loads(json.dumps(datos, cls=DjangoJSONEncoder, sort_keys=True))


def _datos_para_crear(intento):
    """Devuelve los datos guardados en el formato que esperan los servicios de ventas."""
    datos = json.loads(json.dumps(intento.datos))
    envio = datos.get('envio') or {}
    for campo in ('latitud', 'longitud'):
        if envio.get(campo) is not None:
            envio[campo] = Decimal(str(envio[campo]))
    return datos


@transaction.atomic
def iniciar_compra(usuario, datos, es_preventa=False):
    """Prepara el cobro de un carrito (o una reserva) sin registrar todavía el pedido. Devuelve la IntentoCompra."""
    if not configurada():
        raise ErrorNegocio('El pago con QR en línea no está disponible en este momento.')
    cliente = _cliente(usuario)
    resumen = ventas.preparar_compra(usuario, datos, es_preventa)
    normalizados = _datos_normalizados(datos)
    lineas = _datos_normalizados(resumen.lineas)

    # Si el cliente vuelve a confirmar exactamente la misma compra, se reutiliza el QR vigente
    hoy = timezone.localdate()
    candidatos = IntentoCompra.objects.filter(
        cliente=cliente, estado=IntentoCompra.Estado.PENDIENTE, es_preventa=es_preventa,
        monto_total=resumen.total, creado_en__date=hoy,
    )
    for intento in candidatos:
        if intento.datos == normalizados and intento.lineas == lineas and intento.deudas_libelula.filter(estado=DeudaLibelula.Estado.PENDIENTE).exists():
            return intento

    intento = IntentoCompra.objects.create(
        cliente=cliente, es_preventa=es_preventa, datos=normalizados, lineas=lineas,
        monto_subtotal=resumen.subtotal, costo_envio=resumen.costo_envio, monto_total=resumen.total,
    )
    _registrar_deuda(
        cliente=cliente,
        descripcion=f'{"Reserva" if es_preventa else "Compra"} EMSERTEC #{intento.pk}',
        retorno=f'{settings.FRONTEND_URL}/pagar/{intento.pk}',
        lineas=_lineas(intento),
        costo_envio=resumen.costo_envio,
        total=resumen.total,
        vence=hoy + timedelta(days=1),
        vinculo={'intento': intento},
    )
    return intento


def _completar_intento(deuda, forma):
    """Crea el pedido o la preventa de una compra recién pagada. Devuelve el Pago (o None si no se pudo)."""
    intento = IntentoCompra.objects.select_for_update().get(pk=deuda.intento_id)
    if intento.estado != IntentoCompra.Estado.PENDIENTE:
        logger.error('Pago duplicado en Libélula para la compra #%s (deuda %s): revisar y devolver', intento.pk, deuda.identificador)
        return None
    precios = {l['producto_id']: l['precio'] for l in intento.lineas}
    crear = ventas._crear_preventa if intento.es_preventa else ventas._crear_pedido
    try:
        with transaction.atomic():
            documento = crear(intento.cliente.usuario, _datos_para_crear(intento), precios=precios, costo_envio=intento.costo_envio)
    except ErrorNegocio as error:
        # Pagó, pero mientras tanto se agotó el stock (u otro cambio): la tienda debe devolver el dinero
        logger.error('Compra #%s pagada sin poder crear el pedido: %s', intento.pk, error)
        intento.estado = IntentoCompra.Estado.PAGADO_SIN_PEDIDO
        intento.observacion = f'Pagado en Libélula ({forma}, transacción {deuda.id_transaccion}). No se creó el pedido: {error}'[:255]
        intento.save(update_fields=['estado', 'observacion', 'actualizado_en'])
        return None

    pago = Pago.objects.create(
        **services._filtro_documento(documento),
        monto=deuda.monto,
        metodo=MetodoPago.QR,
        estado=Pago.Estado.PENDIENTE,
        referencia_externa=deuda.id_transaccion or deuda.identificador,
        url_pasarela=deuda.url_pasarela,
        observacion=f'Pagado en Libélula ({forma})',
    )
    services.confirmar(pago, None, documento)
    vinculo = services._filtro_documento(documento)
    intento.estado = IntentoCompra.Estado.COMPLETADO
    intento.venta = vinculo.get('venta')
    intento.preventa = vinculo.get('preventa')
    intento.save(update_fields=['estado', 'venta', 'preventa', 'actualizado_en'])
    deuda.venta, deuda.preventa = intento.venta, intento.preventa
    return pago


def _intento_del_cliente(usuario, intento_id):
    intento = IntentoCompra.objects.filter(pk=intento_id, cliente=_cliente(usuario)).first()
    if intento is None:
        raise ErrorNegocio('La compra no existe.')
    return intento


def mi_compra(usuario, intento_id):
    return _intento_del_cliente(usuario, intento_id)


def verificar_compra_del_cliente(usuario, intento_id):
    """La compra del cliente, después de preguntar a Libélula si ya se pagó (como mucho cada 5 s)."""
    intento = _intento_del_cliente(usuario, intento_id)
    if intento.estado == IntentoCompra.Estado.PENDIENTE:
        for deuda in intento.deudas_libelula.filter(estado=DeudaLibelula.Estado.PENDIENTE):
            if cache.add(f'libelula:verificar:{deuda.pk}', True, SEGUNDOS_ENTRE_CONSULTAS):
                try:
                    verificar(deuda)
                except ErrorNegocio:
                    pass  # si Libélula no responde, el cliente sigue viendo el QR y se vuelve a consultar
        intento.refresh_from_db()
    return intento


def verificar_compras_pendientes(horas=48):
    """Revisa las compras aún sin pagar de los últimos días (por si el aviso de Libélula no llegó)."""
    desde = timezone.now() - timedelta(hours=horas)
    revisadas = 0
    deudas = DeudaLibelula.objects.filter(
        estado=DeudaLibelula.Estado.PENDIENTE, intento__estado=IntentoCompra.Estado.PENDIENTE, creado_en__gte=desde,
    )
    for deuda in deudas.order_by('-creado_en')[:30]:
        try:
            verificar(deuda)
            revisadas += 1
        except ErrorNegocio:
            pass
    return revisadas


# ---------------------------------------------------------------- Pedidos o preventas ya registrados

@transaction.atomic
def iniciar_pago(usuario, venta_id=None, preventa_id=None):
    """Deuda vigente en Libélula para pagar un pedido o preventa ya registrado (la crea si todavía no existe)."""
    if not configurada():
        raise ErrorNegocio('El pago con QR en línea no está disponible: sube el comprobante de tu transferencia.')
    documento = _documento_del_cliente(usuario, venta_id, preventa_id)
    services._exigir_pendiente(documento)
    if documento.metodo_pago != MetodoPago.QR:
        raise ErrorNegocio(f'{documento.codigo} se paga en efectivo.')
    limite = fecha_limite_pago(documento)
    if limite and limite <= timezone.now():
        raise ErrorNegocio('El plazo para pagar venció. Vuelve a realizar tu pedido.')

    vigente = documento.deudas_libelula.filter(estado=DeudaLibelula.Estado.PENDIENTE, monto=documento.monto_total).first()
    if vigente:
        return vigente

    es_venta = isinstance(documento, NotaVenta)
    return _registrar_deuda(
        cliente=documento.cliente,
        descripcion=f'{"Pedido" if es_venta else "Reserva"} {documento.codigo} · EMSERTEC',
        retorno=f'{settings.FRONTEND_URL}/mi-cuenta/{"pedidos" if es_venta else "preventas"}/{documento.pk}',
        lineas=_lineas(documento),
        costo_envio=documento.costo_envio,
        total=documento.monto_total,
        vence=timezone.localtime(limite).date() if limite else None,
        vinculo=services._filtro_documento(documento),
    )


def verificar(deuda):
    """Consulta en Libélula si la deuda se pagó; si es así, registra el pago (y el pedido). Devuelve la deuda."""
    if deuda.estado != DeudaLibelula.Estado.PENDIENTE:
        return deuda
    datos = _llamar('consultar_deudas/por_identificador', {'identificador': deuda.identificador}).get('datos') or {}
    if datos.get('pagado') and not datos.get('pago_anulado'):
        _registrar_pago(deuda.pk, datos)
    elif datos.get('deuda_expirada'):
        DeudaLibelula.objects.filter(pk=deuda.pk, estado=DeudaLibelula.Estado.PENDIENTE).update(estado=DeudaLibelula.Estado.ANULADA)
    deuda.refresh_from_db()
    return deuda


@transaction.atomic
def _registrar_pago(deuda_id, datos):
    deuda = DeudaLibelula.objects.select_for_update().get(pk=deuda_id)
    if deuda.estado != DeudaLibelula.Estado.PENDIENTE:
        return  # otro aviso o consulta ya lo registró
    pagado = Decimal(str(datos.get('valor_total') or 0))
    if pagado != deuda.monto:
        logger.error('Libélula informa %s pagados para %s (se esperaba %s): no se confirma', pagado, deuda.identificador, deuda.monto)
        return
    forma = datos.get('forma_pago') or 'QR'

    if deuda.intento_id:
        pago = _completar_intento(deuda, forma)
    else:
        documento = services._documento(deuda.venta_id, deuda.preventa_id)
        pago = Pago.objects.create(
            **services._filtro_documento(documento),
            monto=deuda.monto,
            metodo=MetodoPago.QR,
            estado=Pago.Estado.PENDIENTE,
            referencia_externa=deuda.id_transaccion or deuda.identificador,
            url_pasarela=deuda.url_pasarela,
            observacion=f'Pagado en Libélula ({forma})',
        )
        if services._esta_pendiente_de_pago(documento):
            services.confirmar(pago, None, documento)
        else:
            # Llegó el pago de un pedido ya cancelado o pagado: queda en revisión para que la tienda lo devuelva
            pago.observacion = f'Pagado en Libélula ({forma}) cuando {documento.codigo} ya no esperaba pago: revisar y devolver'
            pago.save(update_fields=['observacion', 'actualizado_en'])

    deuda.estado = DeudaLibelula.Estado.PAGADA
    deuda.fecha_pago = timezone.now()
    deuda.forma_pago = forma[:60]
    deuda.pago = pago
    deuda.save(update_fields=['estado', 'fecha_pago', 'forma_pago', 'pago', 'venta', 'preventa', 'actualizado_en'])


def verificar_documento(documento):
    """Revisa las deudas pendientes de un pedido o preventa. Si Libélula no responde, simplemente no cambia nada."""
    for deuda in documento.deudas_libelula.filter(estado=DeudaLibelula.Estado.PENDIENTE):
        try:
            verificar(deuda)
        except ErrorNegocio:
            pass


def aviso_pago_exitoso(id_transaccion):
    """Aviso de Libélula (GET a callback_url). Se verifica con su API antes de dar el pago por bueno."""
    deuda = DeudaLibelula.objects.filter(id_transaccion=id_transaccion).first()
    if deuda is None:
        return False
    verificar(deuda)
    return True


def verificar_del_cliente(usuario, venta_id=None, preventa_id=None):
    """Última deuda del pedido o preventa del cliente, verificada en Libélula (como mucho una consulta cada 5 s)."""
    with transaction.atomic():
        documento = _documento_del_cliente(usuario, venta_id, preventa_id)
        deuda = documento.deudas_libelula.order_by('-creado_en').first()
    if deuda is None:
        return None
    if deuda.estado == DeudaLibelula.Estado.PENDIENTE and cache.add(f'libelula:verificar:{deuda.pk}', True, SEGUNDOS_ENTRE_CONSULTAS):
        try:
            deuda = verificar(deuda)
        except ErrorNegocio:
            pass  # si Libélula no responde, el cliente sigue viendo el QR y se vuelve a consultar
    return deuda
