from dataclasses import dataclass, field
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.core.cache import cache
from django.db import transaction
from django.db.models import Max, ProtectedError
from django.utils import timezone

from apps.catalogo.models import Producto
from apps.core.choices import Departamento, HorarioEntrega, MetodoPago, TipoEntrega
from apps.core.errors import ErrorNegocio, validar_modelo
from apps.core.geo import distancia_km, normalizar_texto
from apps.entregas.models import Entrega
from apps.inventario.models import Almacen
from apps.inventario.services import descontar_de_almacenes, devolver_a_almacenes, stock_vendible
from apps.pagos.models import Pago
from apps.usuarios.models import Cliente

from .models import (
    DetallePreventa, DetalleVenta, Flota, NotaVenta, Preventa, TarifaDepartamento, TarifaDistancia, TerminalBuses,
)

CENTAVOS = Decimal('0.01')
# Campos de DatosEnvio (compartidos por preventa y entrega)
CAMPOS_ENVIO = (
    'tipo_entrega', 'nombre_receptor', 'telefono_receptor', 'departamento_envio', 'ciudad_envio',
    'direccion_envio', 'latitud', 'longitud', 'distancia_km', 'referencia', 'horario_preferido',
    'terminal', 'flota', 'ci_receptor',
)
MOTIVO_EXPIRACION = 'Cancelado automáticamente: no se recibió el pago a tiempo.'


def _obtener(modelo, pk, nombre):
    instancia = modelo.objects.filter(pk=pk).first()
    if instancia is None:
        raise ErrorNegocio(f'{nombre} no existe.')
    return instancia


def _aplicar(instancia, datos, campos):
    for campo in campos:
        if campo in datos:
            setattr(instancia, campo, datos[campo])
    return instancia


def horas_para_pagar_qr():
    return settings.VENTAS['HORAS_PARA_PAGAR_QR']


def fecha_limite_pago(documento):
    """Hasta cuándo puede pagarse por QR un pedido o preventa pendiente (None si no aplica)."""
    pendiente = (
        isinstance(documento, NotaVenta)
        and documento.estado == NotaVenta.Estado.PENDIENTE
        and documento.estado_pago == NotaVenta.EstadoPago.PENDIENTE
    ) or (isinstance(documento, Preventa) and documento.estado == Preventa.Estado.PENDIENTE_PAGO)
    if not pendiente or documento.metodo_pago != MetodoPago.QR:
        return None
    return documento.creado_en + timedelta(hours=horas_para_pagar_qr())


# ---------------------------------------------------------------- Tarifas de envío

CAMPOS_TARIFA_DEPARTAMENTO = ('departamento', 'costo', 'dias_estimados', 'activo')
CAMPOS_TARIFA_DISTANCIA = ('km_desde', 'km_hasta', 'costo', 'activo')


def _guardar_tarifa_distancia(tarifa, datos):
    _aplicar(tarifa, datos, CAMPOS_TARIFA_DISTANCIA)
    if tarifa.km_hasta is not None and tarifa.km_desde is not None and tarifa.km_hasta <= tarifa.km_desde:
        raise ErrorNegocio('"Hasta km" debe ser mayor que "desde km".')
    if tarifa.activo:
        superpuesta = (
            TarifaDistancia.objects.filter(activo=True, km_desde__lt=tarifa.km_hasta, km_hasta__gt=tarifa.km_desde)
            .exclude(pk=tarifa.pk)
            .first()
        )
        if superpuesta:
            raise ErrorNegocio(f'El tramo se superpone con el tramo activo {superpuesta.km_desde}-{superpuesta.km_hasta} km.')
    validar_modelo(tarifa)
    tarifa.save()
    return tarifa


@transaction.atomic
def crear_tarifa_departamento(datos):
    tarifa = _aplicar(TarifaDepartamento(), datos, CAMPOS_TARIFA_DEPARTAMENTO)
    validar_modelo(tarifa)
    tarifa.save()
    return tarifa


@transaction.atomic
def actualizar_tarifa_departamento(tarifa_id, datos):
    tarifa = _aplicar(_obtener(TarifaDepartamento, tarifa_id, 'La tarifa'), datos, CAMPOS_TARIFA_DEPARTAMENTO)
    validar_modelo(tarifa)
    tarifa.save()
    return tarifa


@transaction.atomic
def eliminar_tarifa_departamento(tarifa_id):
    _obtener(TarifaDepartamento, tarifa_id, 'La tarifa').delete()


@transaction.atomic
def crear_tarifa_distancia(datos):
    return _guardar_tarifa_distancia(TarifaDistancia(), datos)


@transaction.atomic
def actualizar_tarifa_distancia(tarifa_id, datos):
    return _guardar_tarifa_distancia(_obtener(TarifaDistancia, tarifa_id, 'La tarifa'), datos)


@transaction.atomic
def eliminar_tarifa_distancia(tarifa_id):
    _obtener(TarifaDistancia, tarifa_id, 'La tarifa').delete()


# ---------------------------------------------------------------- Terminales y flotas (envío departamental)

CAMPOS_TERMINAL = ('nombre', 'departamento', 'ciudad', 'direccion', 'activo')
CAMPOS_FLOTA = ('nombre', 'telefono', 'activo')


@transaction.atomic
def crear_terminal(datos):
    terminal = _aplicar(TerminalBuses(), datos, CAMPOS_TERMINAL)
    validar_modelo(terminal)
    terminal.save()
    return terminal


@transaction.atomic
def actualizar_terminal(terminal_id, datos):
    terminal = _aplicar(_obtener(TerminalBuses, terminal_id, 'La terminal'), datos, CAMPOS_TERMINAL)
    validar_modelo(terminal)
    terminal.save()
    return terminal


@transaction.atomic
def eliminar_terminal(terminal_id):
    terminal = _obtener(TerminalBuses, terminal_id, 'La terminal')
    try:
        terminal.delete()
    except ProtectedError:
        raise ErrorNegocio('La terminal ya se usó en pedidos: desactívala en lugar de eliminarla.') from None


def _guardar_flota(flota, datos):
    _aplicar(flota, datos, CAMPOS_FLOTA)
    validar_modelo(flota)
    flota.save()
    ids = datos.get('terminales_ids')
    if ids is not None:
        terminales = list(TerminalBuses.objects.filter(pk__in=ids))
        if len(terminales) != len(set(ids)):
            raise ErrorNegocio('Alguna de las terminales elegidas no existe.')
        flota.terminales.set(terminales)
    return flota


@transaction.atomic
def crear_flota(datos):
    return _guardar_flota(Flota(), datos)


@transaction.atomic
def actualizar_flota(flota_id, datos):
    return _guardar_flota(_obtener(Flota, flota_id, 'La flota'), datos)


@transaction.atomic
def eliminar_flota(flota_id):
    flota = _obtener(Flota, flota_id, 'La flota')
    try:
        flota.delete()
    except ProtectedError:
        raise ErrorNegocio('La flota ya se usó en pedidos: desactívala en lugar de eliminarla.') from None


# ---------------------------------------------------------------- Cotización de envío

@dataclass
class Cotizacion:
    tipo_entrega: str
    costo: Decimal
    distancia_km: Decimal | None = None
    dias_estimados: int = 0


def tienda_principal():
    tienda = Almacen.objects.filter(es_tienda=True, activo=True).first()
    if tienda is None:
        raise ErrorNegocio('La tienda no está configurada. Comunícate con el administrador.')
    return tienda


def _terminal_activa(terminal_id):
    terminal = TerminalBuses.objects.filter(pk=terminal_id, activo=True).first()
    if terminal is None:
        raise ErrorNegocio('La terminal elegida no está disponible. Elige otra.')
    return terminal


def cotizar_envio(tipo_entrega, departamento=None, ciudad=None, latitud=None, longitud=None, terminal_id=None):
    if tipo_entrega == TipoEntrega.RETIRO_TIENDA:
        return Cotizacion(tipo_entrega, Decimal('0.00'))

    if tipo_entrega == TipoEntrega.DOMICILIO_CIUDAD:
        if latitud is None or longitud is None:
            raise ErrorNegocio('Marca tu ubicación en el mapa para calcular el envío a domicilio.')
        tienda = tienda_principal()
        if tienda.latitud is None or tienda.longitud is None:
            raise ErrorNegocio('La ubicación de la tienda no está configurada. Comunícate con el administrador.')
        factor = Decimal(str(settings.VENTAS['FACTOR_DISTANCIA_RUTA']))
        km = (distancia_km(tienda.latitud, tienda.longitud, latitud, longitud) * factor).quantize(CENTAVOS)
        tarifa = TarifaDistancia.objects.filter(activo=True, km_desde__lte=km, km_hasta__gt=km).first()
        if tarifa is None:
            maximo = TarifaDistancia.objects.filter(activo=True).aggregate(m=Max('km_hasta'))['m'] or 0
            raise ErrorNegocio(
                f'Tu ubicación está a unos {km} km de la tienda, fuera de la cobertura a domicilio '
                f'(hasta {maximo} km). Elige envío a otra ciudad o retiro en tienda.'
            )
        return Cotizacion(tipo_entrega, tarifa.costo, km, 1)

    if tipo_entrega == TipoEntrega.ENVIO_DEPARTAMENTAL:
        if terminal_id:
            terminal = _terminal_activa(terminal_id)
            departamento, ciudad = terminal.departamento, terminal.ciudad
        if not departamento:
            raise ErrorNegocio('Elige el departamento de destino.')
        ciudad_tienda = settings.VENTAS['CIUDAD_TIENDA']
        if departamento == Departamento.SANTA_CRUZ and normalizar_texto(ciudad or '') == normalizar_texto(ciudad_tienda):
            raise ErrorNegocio(f'Para {ciudad_tienda} elige envío a domicilio o retiro en tienda.')
        tarifa = TarifaDepartamento.objects.filter(departamento=departamento, activo=True).first()
        if tarifa is None:
            raise ErrorNegocio(f'Por ahora no hay envíos a {Departamento(departamento).label}.')
        return Cotizacion(tipo_entrega, tarifa.costo, None, tarifa.dias_estimados)

    raise ErrorNegocio('Tipo de entrega no válido.')


def _cotizar(envio):
    return cotizar_envio(
        envio.get('tipo_entrega'), envio.get('departamento'), envio.get('ciudad'),
        envio.get('latitud'), envio.get('longitud'), envio.get('terminal_id'),
    )


def _datos_envio(cliente, envio, cotizacion):
    """Datos de destino normalizados según el tipo de entrega."""
    tipo = cotizacion.tipo_entrega
    ciudad_tienda = settings.VENTAS['CIUDAD_TIENDA']
    direccion = (envio.get('direccion') or '').strip()
    datos = {
        'tipo_entrega': tipo,
        'nombre_receptor': (envio.get('nombre_receptor') or '').strip() or str(cliente),
        'telefono_receptor': (envio.get('telefono_receptor') or '').strip() or cliente.celular,
        'distancia_km': cotizacion.distancia_km,
        'latitud': None,
        'longitud': None,
    }
    if tipo == TipoEntrega.RETIRO_TIENDA:
        tienda = tienda_principal()
        datos.update(departamento_envio=Departamento.SANTA_CRUZ, ciudad_envio=ciudad_tienda,
                     direccion_envio=f'Retiro en {tienda.nombre}: {tienda.ubicacion}'[:255])
    elif tipo == TipoEntrega.DOMICILIO_CIUDAD:
        if not direccion:
            raise ErrorNegocio('Indica la dirección de entrega (calle y número).')
        horario = envio.get('horario_preferido') or HorarioEntrega.CUALQUIERA
        if horario not in HorarioEntrega.values:
            raise ErrorNegocio('Horario de entrega no válido.')
        datos.update(
            departamento_envio=Departamento.SANTA_CRUZ, ciudad_envio=ciudad_tienda, direccion_envio=direccion,
            latitud=envio['latitud'], longitud=envio['longitud'], horario_preferido=horario,
            referencia=(envio.get('referencia') or '').strip()[:255],
        )
    else:
        # Envío departamental: la encomienda viaja en la flota elegida y se retira en la terminal con el carnet
        if not envio.get('terminal_id'):
            raise ErrorNegocio('Elige la terminal de buses donde se recogerá el pedido.')
        terminal = _terminal_activa(envio['terminal_id'])
        flota = Flota.objects.filter(pk=envio.get('flota_id') or 0, activo=True).first()
        if flota is None:
            raise ErrorNegocio('Elige la flota que llevará el pedido.')
        if not flota.terminales.filter(pk=terminal.pk).exists():
            raise ErrorNegocio(f'{flota.nombre} no llega a {terminal.nombre}. Elige otra flota.')
        ci = (envio.get('ci_receptor') or '').strip()
        if not ci:
            raise ErrorNegocio('Indica el carnet de quien recogerá el pedido en la terminal.')
        lugar = f'{terminal.nombre} · {terminal.direccion}' if terminal.direccion else terminal.nombre
        datos.update(
            departamento_envio=terminal.departamento, ciudad_envio=terminal.ciudad, direccion_envio=lugar[:255],
            terminal=terminal, flota=flota, ci_receptor=ci[:20],
        )
    return datos


def _validar_metodo_pago(metodo, tipo_entrega):
    if metodo not in MetodoPago.values:
        raise ErrorNegocio('Método de pago no válido.')
    if metodo == MetodoPago.EFECTIVO and tipo_entrega == TipoEntrega.ENVIO_DEPARTAMENTAL:
        raise ErrorNegocio('Los envíos a otra ciudad o departamento se pagan por QR.')


# ---------------------------------------------------------------- Carrito

def _agrupar_productos(lineas):
    agrupadas = {}
    for linea in lineas or []:
        cantidad = int(linea['cantidad'])
        if cantidad <= 0:
            raise ErrorNegocio('Las cantidades deben ser mayores a cero.')
        producto_id = int(linea['producto_id'])
        agrupadas[producto_id] = agrupadas.get(producto_id, 0) + cantidad
    if not agrupadas:
        raise ErrorNegocio('Tu carrito está vacío.')
    return sorted(agrupadas.items())


def _productos_vendibles(ids):
    return {
        p.pk: p
        for p in Producto.objects.filter(pk__in=ids, estado=Producto.Estado.ACTIVO, categoria__activo=True)
    }


@dataclass
class ItemCarrito:
    producto_id: int
    cantidad: int
    producto: Producto | None = None
    precio_unitario: Decimal = Decimal('0')
    subtotal: Decimal = Decimal('0')
    stock_disponible: int = 0
    disponible: bool = False
    mensaje: str | None = None


@dataclass
class RevisionCarrito:
    items: list = field(default_factory=list)
    subtotal: Decimal = Decimal('0')
    valido: bool = True


def revisar_carrito(lineas):
    """Precios y disponibilidad actuales del carrito (el carrito vive en el frontend)."""
    agrupadas = _agrupar_productos(lineas)
    productos = _productos_vendibles([pid for pid, _ in agrupadas])
    revision = RevisionCarrito()
    for producto_id, cantidad in agrupadas:
        item = ItemCarrito(producto_id=producto_id, cantidad=cantidad, producto=productos.get(producto_id))
        if item.producto is None:
            item.mensaje = 'Este producto ya no está disponible.'
        elif item.producto.es_preventa:
            item.mensaje = 'Este producto está en preventa: resérvalo desde su ficha.'
        else:
            item.precio_unitario = item.producto.precio_venta
            item.subtotal = item.precio_unitario * cantidad
            item.stock_disponible = stock_vendible(producto_id)
            if item.stock_disponible <= 0:
                item.mensaje = 'Agotado.'
            elif item.stock_disponible < cantidad:
                item.mensaje = f'Solo quedan {item.stock_disponible} unidades.'
            else:
                item.disponible = True
                revision.subtotal += item.subtotal
        revision.valido = revision.valido and item.disponible
        revision.items.append(item)
    return revision


# ---------------------------------------------------------------- Pedido (venta online)

def cliente_de(usuario):
    try:
        return usuario.cliente
    except Cliente.DoesNotExist:
        raise ErrorNegocio('Solo las cuentas de cliente pueden comprar. Inicia sesión con tu cuenta de cliente.') from None


def _exigir_pago_previo(metodo):
    """Con la pasarela activa, una compra por QR se paga ANTES de registrarse (ver pagos.libelula.iniciar_compra)."""
    if metodo == MetodoPago.QR and settings.LIBELULA['APP_KEY']:
        raise ErrorNegocio('Para pagar con QR, primero se paga y luego se registra tu pedido. Vuelve a confirmar tu compra.')


def crear_pedido(usuario, datos):
    _exigir_pago_previo(datos.get('metodo_pago'))
    expirar_pendientes()  # libera stock de pedidos vencidos antes de reservar
    return _crear_pedido(usuario, datos)


def _precios_fijos(precios, costo_envio):
    """Precio de cada producto: el actual o, si la compra ya se pagó en línea, el que se cobró."""
    precios = {int(k): Decimal(str(v)) for k, v in (precios or {}).items()}
    return (lambda producto: precios.get(producto.pk, producto.precio_venta)), (
        None if costo_envio is None else Decimal(str(costo_envio))
    )


@transaction.atomic
def _crear_pedido(usuario, datos, precios=None, costo_envio=None):
    """`precios` y `costo_envio` fijan lo ya cobrado (compra pagada en línea antes de crear el pedido)."""
    precio_de, costo_fijo = _precios_fijos(precios, costo_envio)
    cliente = cliente_de(usuario)
    envio = datos.get('envio') or {}
    metodo = datos.get('metodo_pago')
    cotizacion = _cotizar(envio)
    if costo_fijo is not None:
        cotizacion.costo = costo_fijo
    _validar_metodo_pago(metodo, cotizacion.tipo_entrega)
    entrega = Entrega(**_datos_envio(cliente, envio, cotizacion))
    entrega.empresa_transportadora = entrega.flota.nombre if entrega.flota else ''
    validar_modelo(entrega, exclude=['venta'])

    lineas = _agrupar_productos(datos.get('lineas'))
    productos = _productos_vendibles([pid for pid, _ in lineas])
    for producto_id, _ in lineas:
        producto = productos.get(producto_id)
        if producto is None:
            raise ErrorNegocio('Uno de los productos de tu carrito ya no está disponible.')
        if producto.es_preventa:
            raise ErrorNegocio(f'"{producto.nombre}" está en preventa: resérvalo desde su ficha.')

    venta = NotaVenta.objects.create(
        cliente=cliente,
        metodo_pago=metodo,
        monto_subtotal=0,
        costo_envio=cotizacion.costo,
        monto_total=0,
        # En efectivo se cobra al entregar: el pedido queda confirmado. Por QR espera el pago.
        estado=NotaVenta.Estado.CONFIRMADA if metodo == MetodoPago.EFECTIVO else NotaVenta.Estado.PENDIENTE,
    )
    subtotal = Decimal('0')
    for producto_id, cantidad in lineas:  # ordenadas por producto_id: orden de bloqueo estable
        producto = productos[producto_id]
        for control, parte in descontar_de_almacenes(producto, cantidad):
            DetalleVenta.objects.create(
                venta=venta, control=control, precio_unitario=precio_de(producto), cantidad=parte,
                costo_unitario=producto.precio_compra,
            )
        subtotal += precio_de(producto) * cantidad

    venta.monto_subtotal = subtotal
    venta.monto_total = subtotal + cotizacion.costo
    venta.save(update_fields=['monto_subtotal', 'monto_total', 'actualizado_en'])

    entrega.venta = venta
    entrega.fecha_estimada = timezone.localdate() + timedelta(days=cotizacion.dias_estimados)
    entrega.save()
    return venta


@dataclass
class ResumenCompra:
    """Lo que costaría un pedido o preventa, validado igual que al crearlo pero sin guardar nada ni tocar el stock."""

    lineas: list  # [{'producto_id', 'concepto', 'codigo', 'cantidad', 'precio'}]
    subtotal: Decimal
    costo_envio: Decimal
    total: Decimal


def preparar_compra(usuario, datos, es_preventa=False):
    """Valida datos de envío, productos y stock de una compra que se pagará antes de registrarse (QR en línea)."""
    cliente = cliente_de(usuario)
    envio = datos.get('envio') or {}
    metodo = datos.get('metodo_pago')
    if metodo != MetodoPago.QR:
        raise ErrorNegocio('El pago en línea es solo para compras con QR.')
    cotizacion = _cotizar(envio)
    _validar_metodo_pago(metodo, cotizacion.tipo_entrega)
    datos_envio = _datos_envio(cliente, envio, cotizacion)
    if not es_preventa:
        validar_modelo(Entrega(**datos_envio), exclude=['venta'])

    lineas = _agrupar_productos(datos.get('lineas'))
    productos = _productos_vendibles([pid for pid, _ in lineas])
    resumen, subtotal = [], Decimal('0')
    for producto_id, cantidad in lineas:
        producto = productos.get(producto_id)
        if es_preventa:
            if producto is None or not producto.es_preventa:
                raise ErrorNegocio('Solo se pueden reservar productos que están en preventa.')
        else:
            if producto is None:
                raise ErrorNegocio('Uno de los productos de tu carrito ya no está disponible.')
            if producto.es_preventa:
                raise ErrorNegocio(f'"{producto.nombre}" está en preventa: resérvalo desde su ficha.')
            disponible = stock_vendible(producto_id)
            if disponible < cantidad:
                raise ErrorNegocio(f'Solo quedan {disponible} unidades de "{producto.nombre}".' if disponible else f'"{producto.nombre}" se agotó.')
        resumen.append({
            'producto_id': producto_id, 'concepto': producto.nombre[:120], 'codigo': producto.codigo,
            'cantidad': cantidad, 'precio': str(producto.precio_venta),
        })
        subtotal += producto.precio_venta * cantidad
    return ResumenCompra(resumen, subtotal, cotizacion.costo, subtotal + cotizacion.costo)


def tiene_pago_en_revision(documento):
    filtro = {'venta': documento} if isinstance(documento, NotaVenta) else {'preventa': documento}
    return Pago.objects.filter(**filtro, estado=Pago.Estado.PENDIENTE).exists()


def cerrar_pagos_de(documento):
    """Al anular un pedido o preventa: los pagos en revisión se rechazan y los verificados quedan reembolsados."""
    filtro = {'venta': documento} if isinstance(documento, NotaVenta) else {'preventa': documento}
    Pago.objects.filter(**filtro, estado=Pago.Estado.PENDIENTE).update(
        estado=Pago.Estado.RECHAZADO,
        observacion='Documento anulado antes de verificar el pago.',
        fecha_verificacion=timezone.now(),
    )
    Pago.objects.filter(**filtro, estado=Pago.Estado.VERIFICADO).update(estado=Pago.Estado.REEMBOLSADO)


def _cancelar_venta(venta, usuario, motivo):
    devolver_a_almacenes([(d.control_id, d.cantidad) for d in venta.detalles.all()])
    cerrar_pagos_de(venta)
    if venta.estado_pago == NotaVenta.EstadoPago.PAGADO:
        venta.estado_pago = NotaVenta.EstadoPago.REEMBOLSADO
    venta.estado = NotaVenta.Estado.CANCELADA
    venta.fecha_anulacion = timezone.now()
    venta.motivo_anulacion = motivo
    venta.anulado_por = usuario
    venta.save()
    Entrega.objects.filter(venta=venta).update(estado=Entrega.Estado.CANCELADO)
    return venta


def venta_bloqueada(venta_id, **filtros):
    venta = NotaVenta.objects.select_for_update().filter(pk=venta_id, **filtros).first()
    if venta is None:
        raise ErrorNegocio('El pedido no existe.')
    return venta


@transaction.atomic
def cancelar_mi_pedido(usuario, venta_id, motivo=''):
    venta = venta_bloqueada(venta_id, cliente=cliente_de(usuario))
    if venta.estado not in (NotaVenta.Estado.PENDIENTE, NotaVenta.Estado.CONFIRMADA):
        raise ErrorNegocio('Tu pedido ya está en preparación o fue enviado. Comunícate con la tienda.')
    if venta.estado_pago == NotaVenta.EstadoPago.PAGADO:
        raise ErrorNegocio('Tu pedido ya está pagado. Comunícate con la tienda para cancelarlo y gestionar el reembolso.')
    if tiene_pago_en_revision(venta):
        raise ErrorNegocio('Tu comprobante de pago está en revisión. Comunícate con la tienda para cancelar.')
    return _cancelar_venta(venta, usuario, (motivo or '').strip() or 'Cancelado por el cliente.')


@transaction.atomic
def anular_venta(usuario, venta_id, motivo):
    venta = venta_bloqueada(venta_id)
    if venta.estado in (NotaVenta.Estado.ENTREGADA, NotaVenta.Estado.CANCELADA):
        raise ErrorNegocio(f'No se puede anular una venta {venta.get_estado_display().lower()}.')
    if not (motivo or '').strip():
        raise ErrorNegocio('Indica el motivo de la anulación.')
    return _cancelar_venta(venta, usuario, motivo.strip())


TRANSICIONES_VENTA = {
    NotaVenta.Estado.PENDIENTE: {NotaVenta.Estado.CONFIRMADA},
    NotaVenta.Estado.CONFIRMADA: {NotaVenta.Estado.EN_PREPARACION},
    NotaVenta.Estado.EN_PREPARACION: {NotaVenta.Estado.ENVIADA, NotaVenta.Estado.ENTREGADA},
    NotaVenta.Estado.ENVIADA: {NotaVenta.Estado.ENTREGADA},
}


@transaction.atomic
def cambiar_estado_venta(usuario, venta_id, nuevo):
    venta = venta_bloqueada(venta_id)
    actual = NotaVenta.Estado(venta.estado)
    nuevo = NotaVenta.Estado(nuevo)
    if nuevo not in TRANSICIONES_VENTA.get(actual, set()):
        raise ErrorNegocio(f'No se puede pasar una venta de "{actual.label}" a "{nuevo.label}".')
    entrega = Entrega.objects.select_for_update().get(venta=venta)
    es_retiro = entrega.tipo_entrega == TipoEntrega.RETIRO_TIENDA
    pagado = venta.estado_pago == NotaVenta.EstadoPago.PAGADO

    if nuevo == NotaVenta.Estado.CONFIRMADA and not pagado:
        raise ErrorNegocio('El pedido todavía no tiene el pago verificado.')
    if nuevo == NotaVenta.Estado.ENVIADA and es_retiro:
        raise ErrorNegocio('Un retiro en tienda no se envía: márcalo como entregado cuando el cliente lo recoja.')
    if nuevo == NotaVenta.Estado.ENTREGADA:
        if actual == NotaVenta.Estado.EN_PREPARACION and not es_retiro:
            raise ErrorNegocio('Primero marca el pedido como enviado.')
        if not pagado:
            raise ErrorNegocio('Registra el pago antes de marcar el pedido como entregado.')

    venta.estado = nuevo
    venta.usuario = venta.usuario or usuario
    venta.save(update_fields=['estado', 'usuario', 'actualizado_en'])

    ahora = timezone.now()
    if nuevo == NotaVenta.Estado.EN_PREPARACION:
        entrega.estado = Entrega.Estado.LISTO_PARA_RETIRO if es_retiro else Entrega.Estado.EN_PREPARACION
    elif nuevo == NotaVenta.Estado.ENVIADA:
        entrega.estado, entrega.fecha_despacho = Entrega.Estado.DESPACHADO, ahora
    elif nuevo == NotaVenta.Estado.ENTREGADA:
        entrega.estado, entrega.fecha_entrega = Entrega.Estado.ENTREGADO, ahora
    entrega.save()
    return venta


# ---------------------------------------------------------------- Preventa

def crear_preventa(usuario, datos):
    _exigir_pago_previo(datos.get('metodo_pago'))
    expirar_pendientes()
    return _crear_preventa(usuario, datos)


@transaction.atomic
def _crear_preventa(usuario, datos, precios=None, costo_envio=None):
    precio_de, costo_fijo = _precios_fijos(precios, costo_envio)
    cliente = cliente_de(usuario)
    envio = datos.get('envio') or {}
    metodo = datos.get('metodo_pago')
    cotizacion = _cotizar(envio)
    if costo_fijo is not None:
        cotizacion.costo = costo_fijo
    _validar_metodo_pago(metodo, cotizacion.tipo_entrega)

    lineas = _agrupar_productos(datos.get('lineas'))
    productos = _productos_vendibles([pid for pid, _ in lineas])
    subtotal = Decimal('0')
    for producto_id, cantidad in lineas:
        producto = productos.get(producto_id)
        if producto is None or not producto.es_preventa:
            raise ErrorNegocio('Solo se pueden reservar productos que están en preventa.')
        subtotal += precio_de(producto) * cantidad

    lanzamientos = [p.fecha_lanzamiento for p in productos.values() if p.fecha_lanzamiento]
    preventa = Preventa(
        cliente=cliente,
        metodo_pago=metodo,
        monto_subtotal=subtotal,
        costo_envio=cotizacion.costo,
        monto_total=subtotal + cotizacion.costo,
        fecha_estimada=max(lanzamientos) if lanzamientos else None,
        **_datos_envio(cliente, envio, cotizacion),
    )
    validar_modelo(preventa)
    preventa.save()
    for producto_id, cantidad in lineas:
        DetallePreventa.objects.create(
            preventa=preventa, producto_id=producto_id, cantidad=cantidad,
            precio_unitario=precio_de(productos[producto_id]),
        )
    return preventa


def _preventa_bloqueada(preventa_id, **filtros):
    preventa = Preventa.objects.select_for_update().filter(pk=preventa_id, **filtros).first()
    if preventa is None:
        raise ErrorNegocio('La preventa no existe.')
    return preventa


def _cerrar_preventa(preventa, estado, usuario, motivo):
    cerrar_pagos_de(preventa)
    preventa.estado = estado
    preventa.fecha_anulacion = timezone.now()
    preventa.motivo_anulacion = motivo
    preventa.anulado_por = usuario
    preventa.save()
    return preventa


@transaction.atomic
def cancelar_mi_preventa(usuario, preventa_id, motivo=''):
    preventa = _preventa_bloqueada(preventa_id, cliente=cliente_de(usuario))
    if preventa.estado == Preventa.Estado.CONFIRMADA:
        raise ErrorNegocio('Tu preventa ya está pagada. Comunícate con la tienda para cancelarla y gestionar el reembolso.')
    if preventa.estado != Preventa.Estado.PENDIENTE_PAGO:
        raise ErrorNegocio('Esta preventa ya no se puede cancelar.')
    if tiene_pago_en_revision(preventa):
        raise ErrorNegocio('Tu comprobante de pago está en revisión. Comunícate con la tienda para cancelar.')
    return _cerrar_preventa(preventa, Preventa.Estado.CANCELADA, usuario, (motivo or '').strip() or 'Cancelada por el cliente.')


@transaction.atomic
def anular_preventa(usuario, preventa_id, motivo):
    preventa = _preventa_bloqueada(preventa_id)
    if not (motivo or '').strip():
        raise ErrorNegocio('Indica el motivo de la anulación.')
    if preventa.estado == Preventa.Estado.PENDIENTE_PAGO:
        return _cerrar_preventa(preventa, Preventa.Estado.CANCELADA, usuario, motivo.strip())
    if preventa.estado == Preventa.Estado.CONFIRMADA:
        return _cerrar_preventa(preventa, Preventa.Estado.REEMBOLSADA, usuario, motivo.strip())
    raise ErrorNegocio(f'No se puede anular una preventa {preventa.get_estado_display().lower()}.')


@transaction.atomic
def convertir_preventa(usuario, preventa_id):
    """Cuando llega el producto: crea la venta (ya pagada) reservando stock y la entrega con los datos de la preventa."""
    preventa = _preventa_bloqueada(preventa_id)
    if preventa.estado != Preventa.Estado.CONFIRMADA:
        raise ErrorNegocio('Solo se pueden convertir preventas pagadas (confirmadas).')

    venta = NotaVenta.objects.create(
        cliente=preventa.cliente,
        metodo_pago=preventa.metodo_pago,
        monto_subtotal=preventa.monto_subtotal,
        costo_envio=preventa.costo_envio,
        monto_total=preventa.monto_total,
        estado=NotaVenta.Estado.CONFIRMADA,
        estado_pago=NotaVenta.EstadoPago.PAGADO,
        preventa=preventa,
        usuario=usuario,
    )
    for detalle in preventa.detalles.select_related('producto').order_by('producto_id'):
        for control, parte in descontar_de_almacenes(detalle.producto, detalle.cantidad):
            # Se respeta el precio que el cliente pagó al reservar
            DetalleVenta.objects.create(
                venta=venta, control=control, precio_unitario=detalle.precio_unitario, cantidad=parte,
                costo_unitario=detalle.producto.precio_compra,
            )

    Entrega.objects.create(
        venta=venta,
        empresa_transportadora=preventa.flota.nombre if preventa.flota else '',
        **{campo: getattr(preventa, campo) for campo in CAMPOS_ENVIO},
    )

    preventa.estado = Preventa.Estado.CONVERTIDA
    preventa.usuario = usuario
    preventa.save(update_fields=['estado', 'usuario', 'actualizado_en'])
    return venta


# ---------------------------------------------------------------- Vencimiento de pagos QR

def _verificar_libelula_antes_de_vencer(limite):
    from apps.pagos import libelula  # importación diferida: pagos depende de ventas

    por_vencer = [
        *NotaVenta.objects.filter(estado=NotaVenta.Estado.PENDIENTE, creado_en__lt=limite, deudas_libelula__estado='PENDIENTE'),
        *Preventa.objects.filter(estado=Preventa.Estado.PENDIENTE_PAGO, creado_en__lt=limite, deudas_libelula__estado='PENDIENTE'),
    ]
    for documento in por_vencer:
        libelula.verificar_documento(documento)
    # Compras pagadas en línea cuyo aviso no llegó (como mucho una revisión cada 2 minutos)
    if libelula.configurada() and cache.add('libelula:revisar-compras', True, 120):
        libelula.verificar_compras_pendientes()


def expirar_pendientes():
    """Cancela pedidos y preventas QR sin pagar después del plazo; los pedidos devuelven su stock.

    No vencen los que tienen un comprobante en revisión (la demora sería de la tienda, no del cliente).
    Se ejecuta antes de cada pedido y con `python manage.py expirar_pedidos` (programable).
    """
    limite = timezone.now() - timedelta(hours=horas_para_pagar_qr())
    en_revision = Pago.Estado.PENDIENTE
    _verificar_libelula_antes_de_vencer(limite)
    vencidas = (
        NotaVenta.objects.filter(
            estado=NotaVenta.Estado.PENDIENTE,
            estado_pago=NotaVenta.EstadoPago.PENDIENTE,
            metodo_pago=MetodoPago.QR,
            creado_en__lt=limite,
        )
        .exclude(pagos__estado=en_revision)
        .values_list('pk', flat=True)
    )
    ventas = 0
    for venta_id in list(vencidas):
        with transaction.atomic():
            venta = NotaVenta.objects.select_for_update().get(pk=venta_id)
            if venta.estado == NotaVenta.Estado.PENDIENTE and venta.estado_pago == NotaVenta.EstadoPago.PENDIENTE:
                _cancelar_venta(venta, None, MOTIVO_EXPIRACION)
                ventas += 1
    preventas = Preventa.objects.filter(
        estado=Preventa.Estado.PENDIENTE_PAGO, metodo_pago=MetodoPago.QR, creado_en__lt=limite
    ).exclude(pagos__estado=en_revision).update(
        estado=Preventa.Estado.CANCELADA, fecha_anulacion=timezone.now(), motivo_anulacion=MOTIVO_EXPIRACION
    )
    return ventas, preventas
