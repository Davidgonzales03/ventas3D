from django.contrib import admin

from .models import RolDetalle


@admin.register(RolDetalle)
class RolDetalleAdmin(admin.ModelAdmin):
    list_display = ('rol', 'descripcion', 'es_protegido')
