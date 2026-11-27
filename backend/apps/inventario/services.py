from collections import OrderedDict

from django.db import transaction
from django.db.models import F, ProtectedError
from django.utils import timezone

from apps.catalogo.models import Producto
from apps.core.choices import EstadoMovimiento
from apps.core.errors import ErrorNegocio, validar_modelo

from .models import Almacen, ControlProducto, DetalleEgreso, DetalleIngreso, Egreso, Ingreso


def _obtener(modelo, pk, nombre):
    instancia = modelo.objects.filter(pk=pk).first()
    if instancia is None:
        raise ErrorNegocio(f'{nombre} no existe.')
    return instancia


# ---------------------------------------------------------------- Stock (uso compartido con compras y ventas)

def bloquear_control(producto_id, almacen_id, crear=False):
    """Devuelve el ControlProducto bloqueado (SELECT ... FOR UPDATE) para modificar su stock.

    Con crear=True registra el producto en el almacén si todavía no estaba (stock 0).
    Debe llamarse dentro de transaction.atomic().
    """
    control = ControlProducto.objects.select_for_update().filter(producto_id=producto_id, almacen_id=almacen_id).first()
    if control is not None:
        return control
    if not crear:
        raise ErrorNegocio('El producto no está registrado en ese almacén.')
    producto = _obtener(Producto, producto_id, 'El producto')
    almacen = _obtener(Almacen, almacen_id, 'El almacén')
    if not almacen.activo:
        raise ErrorNegocio(f'El almacén "{almacen.nombre}" está inactivo.')
    ControlProducto.objects.get_or_create(producto=producto, almacen=almacen)
    return ControlProducto.objects.select_for_update().get(producto=producto, almacen=almacen)


def sumar_stock(control, cantidad):
    ControlProducto.objects.filter(pk=control.pk).update(
        stock_actual=F('stock_actual') + cantidad, fecha_actualizacion=timezone.now()
    )
    control.refresh_from_db(fields=['stock_actual', 'fecha_actualizacion'])


def restar_stock(control, cantidad):
    if control.stock_actual < cantidad:
        raise ErrorNegocio(
            f'Stock insuficiente de "{control.producto.nombre}" en {control.almacen.nombre}: '
            f'disponible {control.stock_actual}, solicitado {cantidad}.'
        )
    ControlProducto.objects.filter(pk=control.pk).update(
        stock_actual=F('stock_actual') - cantidad, fecha_actualizacion=timezone.now()
    )
    control.refresh_from_db(fields=['stock_actual', 'fecha_actualizacion'])


def stock_vendible(producto_id):
    """Stock total del producto en almacenes activos (sin bloquear)."""
    return sum(
        ControlProducto.objects.filter(producto_id=producto_id, almacen__activo=True).values_list('stock_actual', flat=True)
    )


def descontar_de_almacenes(producto, cantidad):
    """Descuenta `cantidad` repartiéndola entre almacenes activos: primero la tienda, luego los de más stock.

    Devuelve [(control, cantidad_tomada), ...]. Debe llamarse dentro de transaction.atomic() y,
    si hay varios productos, en orden de producto_id para evitar deadlocks.
    """
    controles = list(
        ControlProducto.objects.select_for_update(of=('self',))
        .filter(producto=producto, almacen__activo=True)
        .select_related('almacen')
        .order_by('id')
    )
    disponible = sum(c.stock_actual for c in controles)
    if disponible < cantidad:
        raise ErrorNegocio(
            f'Stock insuficiente de "{producto.nombre}": disponible {disponible}, solicitado {cantidad}.'
        )
    tomado = []
    pendiente = cantidad
    for control in sorted(controles, key=lambda c: (not c.almacen.es_tienda, -c.stock_actual)):
        if pendiente == 0:
            break
        parte = min(control.stock_actual, pendiente)
        if parte > 0:
            control.producto = producto  # evita una consulta extra en el mensaje de error de restar_stock
            restar_stock(control, parte)
            tomado.append((control, parte))
            pendiente -= parte
    return tomado


def devolver_a_almacenes(lineas):
    """Devuelve stock: lineas = [(control_id, cantidad), ...]."""
    for control_id, cantidad in sorted(lineas):
        control = ControlProducto.objects.select_for_update().get(pk=control_id)
        sumar_stock(control, cantidad)


def agrupar_lineas(lineas):
    """Une líneas repetidas (mismo producto y almacén) y las ordena para bloquear siempre en el mismo orden
    (evita deadlocks entre dos operaciones simultáneas)."""
    agrupadas = OrderedDict()
    for linea in lineas:
        cantidad = int(linea['cantidad'])
        if cantidad <= 0:
            raise ErrorNegocio('Las cantidades deben ser mayores a cero.')
        clave = (int(linea['producto_id']), int(linea['almacen_id']))
        agrupadas[clave] = agrupadas.get(clave, 0) + cantidad
    if not agrupadas:
        raise ErrorNegocio('Debes agregar al menos un producto.')
    return sorted(agrupadas.items())


# ---------------------------------------------------------------- Almacén

CAMPOS_ALMACEN = ('nombre', 'ubicacion', 'latitud', 'longitud', 'es_tienda', 'activo')


def _guardar_almacen(almacen, datos):
    for campo in CAMPOS_ALMACEN:
        if campo in datos:
            valor = datos[campo]
            setattr(almacen, campo, valor.strip() if isinstance(valor, str) else valor)
    if almacen.es_tienda and not almacen.activo:
        raise ErrorNegocio('La tienda principal no puede estar inactiva.')
    if almacen.es_tienda:
        # La tienda principal es única: al marcar una, las demás dejan de serlo (misma transacción)
        Almacen.objects.filter(es_tienda=True).exclude(pk=almacen.pk).update(es_tienda=False)
    validar_modelo(almacen)
    almacen.save()
    return almacen


@transaction.atomic
def crear_almacen(datos):
    return _guardar_almacen(Almacen(), datos)


@transaction.atomic
def actualizar_almacen(almacen_id, datos):
    almacen = _obtener(Almacen, almacen_id, 'El almacén')
    if almacen.es_tienda and datos.get('es_tienda') is False:
        raise ErrorNegocio('Para cambiar la tienda principal, marca otro almacén como tienda.')
    return _guardar_almacen(almacen, datos)


@transaction.atomic
def eliminar_almacen(almacen_id):
    almacen = _obtener(Almacen, almacen_id, 'El almacén')
    if almacen.es_tienda:
        raise ErrorNegocio('No se puede eliminar la tienda principal.')
    try:
        almacen.delete()
    except ProtectedError:
        raise ErrorNegocio(
            f'No se puede eliminar "{almacen.nombre}" porque tiene productos registrados. '
            'Puedes desactivar el registro en su lugar.'
        )


# ---------------------------------------------------------------- Control de producto

@transaction.atomic
def registrar_producto_en_almacen(producto_id, almacen_id, stock_minimo=0):
    if ControlProducto.objects.filter(producto_id=producto_id, almacen_id=almacen_id).exists():
        raise ErrorNegocio('El producto ya está registrado en ese almacén.')
    control = bloquear_control(producto_id, almacen_id, crear=True)
    control.stock_minimo = stock_minimo
    validar_modelo(control)
    control.save(update_fields=['stock_minimo', 'fecha_actualizacion'])
    return control


@transaction.atomic
def actualizar_stock_minimo(control_id, stock_minimo):
    control = _obtener(ControlProducto, control_id, 'El registro de stock')
    if stock_minimo < 0:
        raise ErrorNegocio('El stock mínimo no puede ser negativo.')
    control.stock_minimo = stock_minimo
    control.save(update_fields=['stock_minimo', 'fecha_actualizacion'])
    return control


@transaction.atomic
def eliminar_control_producto(control_id):
    control = _obtener(ControlProducto, control_id, 'El registro de stock')
    if control.stock_actual > 0:
        raise ErrorNegocio('Solo se puede quitar un producto del almacén cuando su stock es 0.')
    try:
        control.delete()
    except ProtectedError:
        raise ErrorNegocio('No se puede quitar porque el producto ya tiene movimientos en este almacén.')


# ---------------------------------------------------------------- Ingresos y egresos

def validar_fecha_documento(fecha):
    if fecha is None:
        return timezone.now()
    if fecha > timezone.now():
        raise ErrorNegocio('La fecha no puede ser futura.')
    return fecha


def _crear_movimiento(modelo, modelo_detalle, campo_cabecera, usuario, datos, aplicar_stock):
    movimiento = modelo(
        fecha=validar_fecha_documento(datos.get('fecha')),
        motivo=(datos.get('motivo') or '').strip(),
        observacion=(datos.get('observacion') or '').strip(),
        usuario=usuario,
    )
    lineas = agrupar_lineas(datos.get('detalles') or [])
    validar_modelo(movimiento, exclude=['usuario', 'anulado_por'])
    movimiento.save()
    for (producto_id, almacen_id), cantidad in lineas:
        control = bloquear_control(producto_id, almacen_id, crear=(modelo is Ingreso))
        aplicar_stock(control, cantidad)
        modelo_detalle.objects.create(**{campo_cabecera: movimiento}, control=control, cantidad=cantidad)
    return movimiento


def anular_documento(modelo, movimiento_id, usuario, motivo, revertir_stock):
    movimiento = modelo.objects.select_for_update().filter(pk=movimiento_id).first()
    if movimiento is None:
        raise ErrorNegocio('El documento no existe.')
    if movimiento.estado == EstadoMovimiento.ANULADO:
        raise ErrorNegocio('El documento ya está anulado.')
    motivo = (motivo or '').strip()
    if not motivo:
        raise ErrorNegocio('Indica el motivo de la anulación.')
    detalles = sorted(movimiento.detalles.all(), key=lambda d: (d.control.producto_id, d.control.almacen_id))
    for detalle in detalles:
        control = bloquear_control(detalle.control.producto_id, detalle.control.almacen_id)
        revertir_stock(control, detalle.cantidad)
    movimiento.estado = EstadoMovimiento.ANULADO
    movimiento.fecha_anulacion = timezone.now()
    movimiento.motivo_anulacion = motivo
    movimiento.anulado_por = usuario
    movimiento.save()
    return movimiento


def _actualizar_movimiento(modelo, movimiento_id, datos):
    movimiento = _obtener(modelo, movimiento_id, 'El movimiento')
    if movimiento.estado == EstadoMovimiento.ANULADO:
        raise ErrorNegocio('No se puede editar un movimiento anulado.')
    for campo in ('motivo', 'observacion'):
        if datos.get(campo) is not None:
            setattr(movimiento, campo, datos[campo].strip())
    validar_modelo(movimiento)
    movimiento.save()
    return movimiento


@transaction.atomic
def crear_ingreso(usuario, datos):
    return _crear_movimiento(Ingreso, DetalleIngreso, 'ingreso', usuario, datos, sumar_stock)


@transaction.atomic
def actualizar_ingreso(ingreso_id, datos):
    return _actualizar_movimiento(Ingreso, ingreso_id, datos)


@transaction.atomic
def anular_ingreso(usuario, ingreso_id, motivo):
    try:
        return anular_documento(Ingreso, ingreso_id, usuario, motivo, restar_stock)
    except ErrorNegocio as error:
        if 'Stock insuficiente' in str(error):
            raise ErrorNegocio(f'No se puede anular el ingreso: parte de ese stock ya salió. {error}')
        raise


@transaction.atomic
def crear_egreso(usuario, datos):
    return _crear_movimiento(Egreso, DetalleEgreso, 'egreso', usuario, datos, restar_stock)


@transaction.atomic
def actualizar_egreso(egreso_id, datos):
    return _actualizar_movimiento(Egreso, egreso_id, datos)


@transaction.atomic
def anular_egreso(usuario, egreso_id, motivo):
    return anular_documento(Egreso, egreso_id, usuario, motivo, sumar_stock)
