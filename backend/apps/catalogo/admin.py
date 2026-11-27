from django.contrib import admin

from .models import Categoria, Marca, Modelo3D, Producto, ProductoImagen, UnidadMedida


@admin.register(Categoria)
class CategoriaAdmin(admin.ModelAdmin):
    list_display = ('nombre', 'slug', 'activo')
    search_fields = ('nombre',)


@admin.register(Marca)
class MarcaAdmin(admin.ModelAdmin):
    list_display = ('nombre', 'origen', 'activo')
    search_fields = ('nombre',)


@admin.register(UnidadMedida)
class UnidadMedidaAdmin(admin.ModelAdmin):
    list_display = ('nombre', 'abreviatura')


class ProductoImagenInline(admin.TabularInline):
    model = ProductoImagen
    extra = 0


class Modelo3DInline(admin.StackedInline):
    model = Modelo3D
    extra = 0
    readonly_fields = ('peso_bytes',)


@admin.register(Producto)
class ProductoAdmin(admin.ModelAdmin):
    list_display = ('codigo', 'nombre', 'categoria', 'marca', 'precio_venta', 'estado', 'es_preventa', 'destacado')
    list_filter = ('estado', 'es_preventa', 'destacado', 'categoria', 'marca')
    search_fields = ('codigo', 'nombre', 'modelo')
    inlines = [ProductoImagenInline, Modelo3DInline]
