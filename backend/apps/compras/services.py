from decimal import Decimal

from django.db import transaction
from django.db.models import ProtectedError

from apps.catalogo.models import Producto
from apps.core.choices import EstadoMovimiento
from apps.core.errors import ErrorNegocio, validar_modelo
from apps.inventario.services import anular_documento, bloquear_control, restar_stock, sumar_stock, validar_fecha_documento

from .models import DetalleCompra, NotaCompra, Proveedor


def _obtener(modelo, pk, nombre):
    instancia = modelo.objects.filter(pk=pk).first()
    if instancia is None:
        raise ErrorNegocio(f'{nombre} no existe.')
    return instancia


# ---------------------------------------------------------------- Proveedor

CAMPOS_PROVEEDOR = ('empresa', 'contacto', 'nit', 'telefono', 'correo', 'direccion', 'activo')


def _guardar_proveedor(proveedor, datos):
    for campo in CAMPOS_PROVEEDOR:
        if campo in datos:
            valor = datos[campo]
            setattr(proveedor, campo, valor.strip() if isinstance(valor, str) else valor)
    if not proveedor.nit:
        proveedor.nit = None  # NIT vacío no debe chocar con la restricción UNIQUE
    validar_modelo(proveedor)
    proveedor.save()
    return proveedor


@transaction.atomic
def crear_proveedor(datos):
    return _guardar_proveedor(Proveedor(), datos)


@transaction.atomic
def actualizar_proveedor(proveedor_id, datos):
    return _guardar_proveedor(_obtener(Proveedor, proveedor_id, 'El proveedor'), datos)


@transaction.atomic
def eliminar_proveedor(proveedor_id):
    proveedor = _obtener(Proveedor, proveedor_id, 'El proveedor')
    try:
        proveedor.delete()
    except ProtectedError:
        raise ErrorNegocio(
            f'No se puede eliminar "{proveedor.empresa}" porque tiene compras registradas. '
            'Puedes desactivar el registro en su lugar.'
        )


# ---------------------------------------------------------------- Nota de compra

def _agrupar_lineas_compra(lineas):
    """Une líneas del mismo producto y almacén (deben tener el mismo precio) y las ordena para bloquear."""
    agrupadas = {}
    for linea in lineas:
        cantidad = int(linea['cantidad'])
        precio = Decimal(linea['precio_unitario'])
        if cantidad <= 0:
            raise ErrorNegocio('Las cantidades deben ser mayores a cero.')
        if precio < 0:
            raise ErrorNegocio('El precio unitario no puede ser negativo.')
        clave = (int(linea['producto_id']), int(linea['almacen_id']))
        if clave in agrupadas:
            if agrupadas[clave]['precio'] != precio:
                raise ErrorNegocio('Un mismo producto en el mismo almacén aparece con precios distintos.')
            agrupadas[clave]['cantidad'] += cantidad
        else:
            agrupadas[clave] = {'cantidad': cantidad, 'precio': precio}
    if not agrupadas:
        raise ErrorNegocio('Debes agregar al menos un producto.')
    return sorted(agrupadas.items())


@transaction.atomic
def crear_compra(usuario, datos):
    """Registra la compra, suma el stock y (por defecto) actualiza el precio de compra de cada producto."""
    proveedor = _obtener(Proveedor, datos.get('proveedor_id'), 'El proveedor')
    if not proveedor.activo:
        raise ErrorNegocio(f'El proveedor "{proveedor.empresa}" está inactivo.')
    lineas = _agrupar_lineas_compra(datos.get('detalles') or [])

    compra = NotaCompra(
        fecha=validar_fecha_documento(datos.get('fecha')),
        observacion=(datos.get('observacion') or '').strip(),
        proveedor=proveedor,
        usuario=usuario,
    )
    compra.save()

    total = Decimal('0')
    for (producto_id, almacen_id), linea in lineas:
        control = bloquear_control(producto_id, almacen_id, crear=True)
        sumar_stock(control, linea['cantidad'])
        DetalleCompra.objects.create(
            compra=compra, control=control, cantidad=linea['cantidad'], precio_unitario=linea['precio']
        )
        total += linea['cantidad'] * linea['precio']
        if datos.get('actualizar_precio_compra', True):
            # Último costo conocido. Se actualiza directo: una compra es un hecho, aunque supere el precio de venta
            Producto.objects.filter(pk=producto_id).update(precio_compra=linea['precio'])

    compra.total = total
    compra.save(update_fields=['total', 'actualizado_en'])
    return compra


@transaction.atomic
def actualizar_compra(compra_id, observacion):
    compra = _obtener(NotaCompra, compra_id, 'La compra')
    if compra.estado == EstadoMovimiento.ANULADO:
        raise ErrorNegocio('No se puede editar una compra anulada.')
    compra.observacion = (observacion or '').strip()
    validar_modelo(compra)
    compra.save(update_fields=['observacion', 'actualizado_en'])
    return compra


@transaction.atomic
def anular_compra(usuario, compra_id, motivo):
    try:
        return anular_documento(NotaCompra, compra_id, usuario, motivo, restar_stock)
    except ErrorNegocio as error:
        if 'Stock insuficiente' in str(error):
            raise ErrorNegocio(f'No se puede anular la compra: parte de ese stock ya salió. {error}')
        raise
