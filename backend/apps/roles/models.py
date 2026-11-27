from django.contrib.auth.models import Group
from django.db import models

from apps.core.models import ModeloBase


class RolDetalle(ModeloBase):
    """Datos extra de un rol (Group de Django). Un rol protegido no se puede editar ni eliminar."""

    id = models.BigAutoField(primary_key=True, db_column='id_rol_detalle')
    rol = models.OneToOneField(Group, on_delete=models.CASCADE, related_name='detalle', db_column='id_rol')
    descripcion = models.CharField(max_length=255, blank=True)
    es_protegido = models.BooleanField(default=False)

    class Meta:
        db_table = 'rol_detalle'
        verbose_name = 'detalle de rol'
        verbose_name_plural = 'detalles de rol'

    def __str__(self):
        return self.rol.name
