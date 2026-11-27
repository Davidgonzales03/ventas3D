from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import Cliente, Usuario


@admin.register(Usuario)
class UsuarioAdmin(UserAdmin):
    list_display = ('username', 'nombre_completo', 'email', 'is_staff', 'is_active', 'last_login')
    list_filter = ('is_staff', 'is_active', 'groups')
    search_fields = ('username', 'nombre_completo', 'email')
    ordering = ('nombre_completo',)
    fieldsets = (
        (None, {'fields': ('username', 'password')}),
        ('Datos personales', {'fields': ('nombre_completo', 'email')}),
        ('Permisos', {'fields': ('is_active', 'is_staff', 'is_superuser', 'groups', 'user_permissions')}),
        ('Fechas', {'fields': ('last_login', 'date_joined')}),
    )
    readonly_fields = ('last_login', 'date_joined')
    add_fieldsets = (
        (None, {
            'classes': ('wide',),
            'fields': ('username', 'nombre_completo', 'email', 'password1', 'password2', 'is_staff', 'groups'),
        }),
    )


@admin.register(Cliente)
class ClienteAdmin(admin.ModelAdmin):
    list_display = ('nombre', 'apellido', 'ci', 'celular', 'departamento', 'ciudad')
    list_filter = ('departamento',)
    search_fields = ('nombre', 'apellido', 'ci', 'usuario__email')
    raw_id_fields = ('usuario',)
