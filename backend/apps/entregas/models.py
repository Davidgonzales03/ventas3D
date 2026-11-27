from django.conf import settings
from django.db import models

from apps.core.models import ModeloBase
from apps.ventas.models import DatosEnvio, NotaVenta


class Entrega(DatosEnvio, ModeloBase):
    """Logística de una venta: retiro en tienda, domicilio en la ciudad o envío departamental."""

    class Estado(models.TextChoices):
        PENDIENTE = 'PENDIENTE', 'Pendiente'
        EN_PREPARACION = 'EN_PREPARACION', 'En preparación'
        LISTO_PARA_RETIRO = 'LISTO_PARA_RETIRO', 'Listo para retiro'
        DESPACHADO = 'DESPACHADO', 'Despachado'
        ENTREGADO = 'ENTREGADO', 'Entregado'
        CANCELADO = 'CANCELADO', 'Cancelado'

    id = models.BigAutoField(primary_key=True, db_column='id_entrega')
    venta = models.OneToOneField(NotaVenta, on_delete=models.PROTECT, related_name='entrega', db_column='id_venta')
    empresa_transportadora = models.CharField(max_length=100, blank=True)
    numero_guia = models.CharField('número de guía / ruta', max_length=50, blank=True)
    foto_paquete = models.ImageField(upload_to='entregas/paquetes/', null=True, blank=True)
    fecha_estimada = models.DateField(null=True, blank=True)
    fecha_despacho = models.DateTimeField(null=True, blank=True)
    fecha_entrega = models.DateTimeField(null=True, blank=True)
    comprobante_envio = models.FileField(upload_to='entregas/comprobantes/', null=True, blank=True)
    evidencia_entrega = models.ImageField(upload_to='entregas/evidencias/', null=True, blank=True)
    estado = models.CharField(max_length=30, choices=Estado.choices, default=Estado.PENDIENTE)
    observacion = models.CharField('observación', max_length=255, blank=True)
    fecha_asignacion = models.DateTimeField('fecha de asignación', null=True, blank=True)
    repartidor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='entregas_asignadas',
        db_column='id_usuario',
    )

    class Meta:
        db_table = 'entrega'
        verbose_name = 'entrega'
        verbose_name_plural = 'entregas'
        ordering = ['-creado_en']
        permissions = [
            ('despachar_entrega', 'Despachar y confirmar entregas'),
            ('asignar_repartidor', 'Asignar repartidores y supervisar todas las entregas'),
        ]

    def __str__(self):
        return f'Entrega de {self.venta}'
