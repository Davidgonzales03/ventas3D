from django.contrib import admin

from .models import Entrega


@admin.register(Entrega)
class EntregaAdmin(admin.ModelAdmin):
    list_display = ('venta', 'tipo_entrega', 'ciudad_envio', 'estado', 'repartidor', 'fecha_entrega')
    list_filter = ('estado', 'tipo_entrega')
