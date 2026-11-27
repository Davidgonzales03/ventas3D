from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone

from apps.core.choices import EstadoMovimiento
from apps.core.models import Anulable, ModeloBase
from apps.inventario.models import ControlProducto


class Proveedor(ModeloBase):
    id = models.BigAutoField(primary_key=True, db_column='id_proveedor')
    empresa = models.CharField(max_length=150)
    contacto = models.CharField(max_length=150, blank=True)
    nit = models.CharField('NIT', max_length=30, unique=True, null=True, blank=True)
    telefono = models.CharField('teléfono', max_length=20, blank=True)
    correo = models.EmailField(max_length=100, blank=True)
    direccion = models.CharField('dirección', max_length=255, blank=True)
    activo = models.BooleanField(default=True)

    class Meta:
        db_table = 'proveedor'
        verbose_name = 'proveedor'
        verbose_name_plural = 'proveedores'
        ordering = ['empresa']

    def __str__(self):
        return self.empresa


class NotaCompra(Anulable, ModeloBase):
    id = models.BigAutoField(primary_key=True, db_column='id_compra')
    fecha = models.DateTimeField(default=timezone.now)
    total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    estado = models.CharField(max_length=20, choices=EstadoMovimiento.choices, default=EstadoMovimiento.REGISTRADO)
    observacion = models.CharField('observación', max_length=255, blank=True)
    proveedor = models.ForeignKey(
        Proveedor, on_delete=models.PROTECT, related_name='compras', db_column='id_proveedor'
    )
    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='compras', db_column='id_usuario'
    )

    class Meta:
        db_table = 'nota_compra'
        verbose_name = 'nota de compra'
        verbose_name_plural = 'notas de compra'
        ordering = ['-fecha']
        permissions = [('anular_compra', 'Anular compras')]
        constraints = [models.CheckConstraint(condition=Q(total__gte=0), name='ck_nota_compra_total')]

    def __str__(self):
        return f'Compra #{self.pk} - {self.proveedor}'


class DetalleCompra(models.Model):
    id = models.BigAutoField(primary_key=True, db_column='id_detalle_compra')
    compra = models.ForeignKey(NotaCompra, on_delete=models.CASCADE, related_name='detalles', db_column='id_compra')
    control = models.ForeignKey(
        ControlProducto, on_delete=models.PROTECT, related_name='detalles_compra', db_column='id_control'
    )
    precio_unitario = models.DecimalField(max_digits=12, decimal_places=2)
    cantidad = models.PositiveIntegerField()

    class Meta:
        db_table = 'detalle_compra'
        verbose_name = 'detalle de compra'
        verbose_name_plural = 'detalles de compra'
        constraints = [
            models.UniqueConstraint(fields=['compra', 'control'], name='uq_detalle_compra'),
            models.CheckConstraint(condition=Q(cantidad__gt=0), name='ck_detalle_compra_cantidad'),
            models.CheckConstraint(condition=Q(precio_unitario__gte=0), name='ck_detalle_compra_precio'),
        ]

    @property
    def subtotal(self):
        return self.precio_unitario * self.cantidad
