"""Opciones compartidas entre varios módulos."""

from django.db import models


class Departamento(models.TextChoices):
    SANTA_CRUZ = 'SANTA_CRUZ', 'Santa Cruz'
    LA_PAZ = 'LA_PAZ', 'La Paz'
    COCHABAMBA = 'COCHABAMBA', 'Cochabamba'
    ORURO = 'ORURO', 'Oruro'
    POTOSI = 'POTOSI', 'Potosí'
    CHUQUISACA = 'CHUQUISACA', 'Chuquisaca'
    TARIJA = 'TARIJA', 'Tarija'
    BENI = 'BENI', 'Beni'
    PANDO = 'PANDO', 'Pando'


class TipoEntrega(models.TextChoices):
    RETIRO_TIENDA = 'RETIRO_TIENDA', 'Retiro en tienda'
    DOMICILIO_CIUDAD = 'DOMICILIO_CIUDAD', 'Domicilio en la ciudad'
    ENVIO_DEPARTAMENTAL = 'ENVIO_DEPARTAMENTAL', 'Envío a otra ciudad o departamento'


class HorarioEntrega(models.TextChoices):
    """Franja que prefiere el cliente para recibir un delivery."""

    CUALQUIERA = 'CUALQUIERA', 'Cualquier hora'
    MANANA = 'MANANA', 'Mañana (9:00 a 12:30)'
    TARDE = 'TARDE', 'Tarde (14:30 a 19:00)'


class MetodoPago(models.TextChoices):
    QR = 'QR', 'QR (Libélula)'
    EFECTIVO = 'EFECTIVO', 'Efectivo (al retirar o contra entrega)'


class EstadoMovimiento(models.TextChoices):
    """Estado de ingresos, egresos y compras."""

    REGISTRADO = 'REGISTRADO', 'Registrado'
    ANULADO = 'ANULADO', 'Anulado'
