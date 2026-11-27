from django.contrib import admin

from .models import DetallePreventa, DetalleVenta, NotaVenta, Preventa, TarifaDepartamento, TarifaDistancia


@admin.register(TarifaDepartamento)
class TarifaDepartamentoAdmin(admin.ModelAdmin):
    list_display = ('departamento', 'costo', 'dias_estimados', 'activo')


@admin.register(TarifaDistancia)
class TarifaDistanciaAdmin(admin.ModelAdmin):
    list_display = ('km_desde', 'km_hasta', 'costo', 'activo')


class DetallePreventaInline(admin.TabularInline):
    model = DetallePreventa
    extra = 0


@admin.register(Preventa)
class PreventaAdmin(admin.ModelAdmin):
    list_display = ('id', 'fecha_reserva', 'cliente', 'monto_total', 'estado', 'tipo_entrega')
    list_filter = ('estado', 'tipo_entrega')
    inlines = [DetallePreventaInline]


class DetalleVentaInline(admin.TabularInline):
    model = DetalleVenta
    extra = 0
    raw_id_fields = ('control',)


@admin.register(NotaVenta)
class NotaVentaAdmin(admin.ModelAdmin):
    list_display = ('id', 'fecha_venta', 'cliente', 'monto_total', 'metodo_pago', 'estado', 'estado_pago')
    list_filter = ('estado', 'estado_pago', 'metodo_pago')
    inlines = [DetalleVentaInline]
