from django.contrib import admin

from .models import DetalleCompra, NotaCompra, Proveedor


@admin.register(Proveedor)
class ProveedorAdmin(admin.ModelAdmin):
    list_display = ('empresa', 'contacto', 'nit', 'telefono', 'activo')
    search_fields = ('empresa', 'nit')


class DetalleCompraInline(admin.TabularInline):
    model = DetalleCompra
    extra = 0
    raw_id_fields = ('control',)


@admin.register(NotaCompra)
class NotaCompraAdmin(admin.ModelAdmin):
    list_display = ('id', 'fecha', 'proveedor', 'total', 'estado', 'usuario')
    list_filter = ('estado',)
    inlines = [DetalleCompraInline]
