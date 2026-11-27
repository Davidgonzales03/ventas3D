from django.db import models


class Reporte(models.Model):
    """Sin tabla (managed=False): solo existe para colgar el permiso `reportes.ver_reportes`."""

    class Meta:
        managed = False
        default_permissions = ()
        permissions = [('ver_reportes', 'Ver reportes y dashboard')]
