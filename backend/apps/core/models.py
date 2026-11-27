from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

VALIDADORES_LATITUD = [MinValueValidator(-90), MaxValueValidator(90)]
VALIDADORES_LONGITUD = [MinValueValidator(-180), MaxValueValidator(180)]


class ModeloBase(models.Model):
    """Agrega fechas de auditoría a todas las tablas que lo heredan."""

    creado_en = models.DateTimeField(auto_now_add=True)
    actualizado_en = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class Anulable(models.Model):
    """Auditoría de anulación: los documentos con movimiento de stock no se eliminan, se anulan."""

    fecha_anulacion = models.DateTimeField('fecha de anulación', null=True, blank=True)
    motivo_anulacion = models.CharField('motivo de anulación', max_length=255, blank=True)
    anulado_por = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='%(class)s_anulados',
        db_column='id_usuario_anulacion',
    )

    class Meta:
        abstract = True
