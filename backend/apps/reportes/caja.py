"""Caja diaria: el dinero que entró y salió en un día, por método, y cuánto efectivo debería haber en caja.

- Entradas: pagos verificados ese día (aunque después se hayan reembolsado: ese día sí entró el dinero).
- Salidas: reembolsos por productos dañados pagados ese día, y pagos devueltos al anular un pedido o una
  preventa ese día.
- Efectivo esperado = efectivo cobrado - efectivo devuelto. Es lo que debería contarse en caja al cerrar.
"""

from decimal import Decimal

from django.db.models import Q

from apps.pagos.models import Pago
from apps.ventas.models import Devolucion

from .services import CERO, rango

COBRO = 'COBRO'
REEMBOLSO_DANIO = 'REEMBOLSO_DANIO'
DEVOLUCION_ANULACION = 'DEVOLUCION_ANULACION'


def _documento(pago):
    return pago.venta or pago.preventa


def _cliente(documento):
    return f'{documento.cliente.nombre} {documento.cliente.apellido}'.strip()


def _nombre(usuario):
    return (usuario.nombre_completo or usuario.username) if usuario else 'Sistema (pago en línea)'


def movimientos_del_dia(fecha):
    """Lista cronológica de entradas (+) y salidas (-) del día, con quién las registró."""
    r = rango(fecha, fecha)
    relacionados = ('venta__cliente', 'preventa__cliente', 'usuario')
    lista = []
    cobros = Pago.objects.filter(
        estado__in=[Pago.Estado.VERIFICADO, Pago.Estado.REEMBOLSADO],
        fecha_verificacion__gte=r.inicio, fecha_verificacion__lt=r.fin,
    ).select_related(*relacionados)
    for pago in cobros:
        documento = _documento(pago)
        lista.append({
            'hora': pago.fecha_verificacion, 'tipo': COBRO, 'metodo': pago.metodo, 'monto': pago.monto,
            'documento': documento.codigo, 'cliente': _cliente(documento), 'usuario': _nombre(pago.usuario),
        })
    danios = Devolucion.objects.filter(
        estado=Devolucion.Estado.REEMBOLSADA, fecha_resolucion__gte=r.inicio, fecha_resolucion__lt=r.fin,
    ).select_related('venta__cliente', 'usuario')
    for devolucion in danios:
        lista.append({
            'hora': devolucion.fecha_resolucion, 'tipo': REEMBOLSO_DANIO, 'metodo': devolucion.metodo_reembolso,
            'monto': -devolucion.monto_reembolso, 'documento': devolucion.venta.codigo,
            'cliente': _cliente(devolucion.venta), 'usuario': _nombre(devolucion.usuario),
        })
    anulados = Pago.objects.filter(
        Q(venta__fecha_anulacion__gte=r.inicio, venta__fecha_anulacion__lt=r.fin)
        | Q(preventa__fecha_anulacion__gte=r.inicio, preventa__fecha_anulacion__lt=r.fin),
        estado=Pago.Estado.REEMBOLSADO,
    ).select_related(*relacionados, 'venta__anulado_por', 'preventa__anulado_por')
    for pago in anulados:
        documento = _documento(pago)
        lista.append({
            'hora': documento.fecha_anulacion, 'tipo': DEVOLUCION_ANULACION, 'metodo': pago.metodo, 'monto': -pago.monto,
            'documento': documento.codigo, 'cliente': _cliente(documento), 'usuario': _nombre(documento.anulado_por),
        })
    lista.sort(key=lambda m: m['hora'])
    return lista


def caja(fecha):
    movimientos = movimientos_del_dia(fecha)
    por_metodo = {}
    por_usuario = {}
    for m in movimientos:
        fila = por_metodo.setdefault(m['metodo'], {'metodo': m['metodo'], 'entradas': CERO, 'salidas': CERO, 'cantidad': 0})
        fila['cantidad'] += 1
        if m['monto'] >= 0:
            fila['entradas'] += m['monto']
        else:
            fila['salidas'] -= m['monto']
        if m['metodo'] == Devolucion.MetodoReembolso.EFECTIVO:
            persona = por_usuario.setdefault(m['usuario'], {'nombre': m['usuario'], 'efectivo': CERO, 'movimientos': 0})
            persona['efectivo'] += m['monto']
            persona['movimientos'] += 1
    for fila in por_metodo.values():
        fila['neto'] = fila['entradas'] - fila['salidas']
    entradas = sum((f['entradas'] for f in por_metodo.values()), Decimal('0'))
    salidas = sum((f['salidas'] for f in por_metodo.values()), Decimal('0'))
    efectivo = por_metodo.get(Devolucion.MetodoReembolso.EFECTIVO)
    return {
        'fecha': fecha,
        'entradas': entradas,
        'salidas': salidas,
        'neto': entradas - salidas,
        'efectivo_esperado': efectivo['neto'] if efectivo else CERO,
        'por_metodo': sorted(por_metodo.values(), key=lambda f: f['metodo']),
        'por_usuario': sorted(por_usuario.values(), key=lambda p: p['nombre']),
        'movimientos': movimientos,
    }
