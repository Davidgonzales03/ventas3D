from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone

from apps.catalogo.models import Producto
from apps.core.choices import EstadoMovimiento
from apps.core.models import VALIDADORES_LATITUD, VALIDADORES_LONGITUD, Anulable, ModeloBase


class Almacen(ModeloBase):
    id = models.BigAutoField(primary_key=True, db_column='id_almacen')
    nombre = models.CharField(max_length=100, unique=True)
    ubicacion = models.CharField('ubicación', max_length=255)
    latitud = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True, validators=VALIDADORES_LATITUD
    )
    longitud = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True, validators=VALIDADORES_LONGITUD
    )
    es_tienda = models.BooleanField(
        default=False,
        help_text='Punto de retiro y origen para calcular la distancia de los envíos a domicilio',
    )
    activo = models.BooleanField(default=True)

    class Meta:
        db_table = 'almacen'
        verbose_name = 'almacén'
        verbose_name_plural = 'almacenes'
        ordering = ['nombre']
        constraints = [
            # Solo puede haber una tienda principal
            models.UniqueConstraint(fields=['es_tienda'], condition=Q(es_tienda=True), name='uq_almacen_una_tienda'),
        ]

    def __str__(self):
        return self.nombre


class ControlProducto(models.Model):
    """Stock de un producto en un almacén (clase de asociación producto - almacén)."""

    id = models.BigAutoField(primary_key=True, db_column='id_control')
    producto = models.ForeignKey(
        Producto, on_delete=models.PROTECT, related_name='controles', db_column='id_producto'
    )
    almacen = models.ForeignKey(Almacen, on_delete=models.PROTECT, related_name='controles', db_column='id_almacen')
    stock_actual = models.PositiveIntegerField(default=0)
    stock_minimo = models.PositiveIntegerField('stock mínimo', default=0)
    fecha_actualizacion = models.DateTimeField('fecha de actualización', auto_now=True)

    class Meta:
        db_table = 'control_producto'
        verbose_name = 'control de producto'
        verbose_name_plural = 'control de productos'
        ordering = ['producto__nombre', 'almacen__nombre']
        constraints = [
            models.UniqueConstraint(fields=['producto', 'almacen'], name='uq_control_producto_almacen'),
        ]

    def __str__(self):
        return f'{self.producto} @ {self.almacen}: {self.stock_actual}'

    @property
    def stock_bajo(self):
        return self.stock_actual <= self.stock_minimo


class MovimientoAlmacen(Anulable, ModeloBase):
    """Base común de ingreso y egreso (cada uno tiene su propia tabla)."""

    fecha = models.DateTimeField(default=timezone.now)
    motivo = models.CharField(max_length=150)
    observacion = models.CharField('observación', max_length=255, blank=True)
    estado = models.CharField(max_length=20, choices=EstadoMovimiento.choices, default=EstadoMovimiento.REGISTRADO)

    class Meta:
        abstract = True
        ordering = ['-fecha']


class Ingreso(MovimientoAlmacen):
    id = models.BigAutoField(primary_key=True, db_column='id_ingreso')
    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='ingresos', db_column='id_usuario'
    )

    class Meta(MovimientoAlmacen.Meta):
        db_table = 'ingreso'
        verbose_name = 'ingreso'
        verbose_name_plural = 'ingresos'
        permissions = [('anular_ingreso', 'Anular ingresos')]

    def __str__(self):
        return f'Ingreso #{self.pk} - {self.motivo}'


class DetalleIngreso(models.Model):
    id = models.BigAutoField(primary_key=True, db_column='id_detalle_ingreso')
    ingreso = models.ForeignKey(Ingreso, on_delete=models.CASCADE, related_name='detalles', db_column='id_ingreso')
    control = models.ForeignKey(
        ControlProducto, on_delete=models.PROTECT, related_name='detalles_ingreso', db_column='id_control'
    )
    cantidad = models.PositiveIntegerField()

    class Meta:
        db_table = 'detalle_ingreso'
        verbose_name = 'detalle de ingreso'
        verbose_name_plural = 'detalles de ingreso'
        constraints = [
            models.UniqueConstraint(fields=['ingreso', 'control'], name='uq_detalle_ingreso'),
            models.CheckConstraint(condition=Q(cantidad__gt=0), name='ck_detalle_ingreso_cantidad'),
        ]


class Egreso(MovimientoAlmacen):
    id = models.BigAutoField(primary_key=True, db_column='id_egreso')
    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='egresos', db_column='id_usuario'
    )

    class Meta(MovimientoAlmacen.Meta):
        db_table = 'egreso'
        verbose_name = 'egreso'
        verbose_name_plural = 'egresos'
        permissions = [('anular_egreso', 'Anular egresos')]

    def __str__(self):
        return f'Egreso #{self.pk} - {self.motivo}'


class DetalleEgreso(models.Model):
    id = models.BigAutoField(primary_key=True, db_column='id_detalle_egreso')
    egreso = models.ForeignKey(Egreso, on_delete=models.CASCADE, related_name='detalles', db_column='id_egreso')
    control = models.ForeignKey(
        ControlProducto, on_delete=models.PROTECT, related_name='detalles_egreso', db_column='id_control'
    )
    cantidad = models.PositiveIntegerField()

    class Meta:
        db_table = 'detalle_egreso'
        verbose_name = 'detalle de egreso'
        verbose_name_plural = 'detalles de egreso'
        constraints = [
            models.UniqueConstraint(fields=['egreso', 'control'], name='uq_detalle_egreso'),
            models.CheckConstraint(condition=Q(cantidad__gt=0), name='ck_detalle_egreso_cantidad'),
        ]
