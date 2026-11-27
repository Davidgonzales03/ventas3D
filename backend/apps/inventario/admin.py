from django.contrib import admin

from .models import Almacen, ControlProducto, DetalleEgreso, DetalleIngreso, Egreso, Ingreso


@admin.register(Almacen)
class AlmacenAdmin(admin.ModelAdmin):
    list_display = ('nombre', 'ubicacion', 'es_tienda', 'activo')


@admin.register(ControlProducto)
class ControlProductoAdmin(admin.ModelAdmin):
    list_display = ('producto', 'almacen', 'stock_actual', 'stock_minimo', 'fecha_actualizacion')
    list_filter = ('almacen',)
    search_fields = ('producto__nombre', 'producto__codigo')


class DetalleIngresoInline(admin.TabularInline):
    model = DetalleIngreso
    extra = 0
    raw_id_fields = ('control',)


@admin.register(Ingreso)
class IngresoAdmin(admin.ModelAdmin):
    list_display = ('id', 'fecha', 'motivo', 'estado', 'usuario')
    list_filter = ('estado',)
    inlines = [DetalleIngresoInline]


class DetalleEgresoInline(admin.TabularInline):
    model = DetalleEgreso
    extra = 0
    raw_id_fields = ('control',)


@admin.register(Egreso)
class EgresoAdmin(admin.ModelAdmin):
    list_display = ('id', 'fecha', 'motivo', 'estado', 'usuario')
    list_filter = ('estado',)
    inlines = [DetalleEgresoInline]
