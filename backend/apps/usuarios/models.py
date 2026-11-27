from django.contrib.auth.models import AbstractUser
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.db import models

from apps.core.choices import Departamento
from apps.core.models import ModeloBase


class Usuario(AbstractUser):
    """Cuenta única de acceso: personal de la tienda (is_staff) y clientes (tienen perfil Cliente).

    Los roles y permisos son los Group y Permission de Django.
    """

    id = models.BigAutoField(primary_key=True, db_column='id_usuario')
    username = models.CharField(
        'nombre de usuario',
        max_length=150,
        unique=True,
        db_column='user_name',
        validators=[UnicodeUsernameValidator()],
        error_messages={'unique': 'Ya existe un usuario con ese nombre de usuario.'},
    )
    email = models.EmailField(
        'correo',
        unique=True,
        db_column='correo',
        error_messages={'unique': 'Ya existe una cuenta con ese correo.'},
    )
    nombre_completo = models.CharField(max_length=150)
    is_active = models.BooleanField('activo', default=True, db_column='activo')
    date_joined = models.DateTimeField('fecha de registro', auto_now_add=True, db_column='fecha_registro')
    actualizado_en = models.DateTimeField(auto_now=True)

    first_name = None
    last_name = None

    REQUIRED_FIELDS = ['email', 'nombre_completo']

    class Meta:
        db_table = 'usuario'
        verbose_name = 'usuario'
        verbose_name_plural = 'usuarios'
        ordering = ['nombre_completo']

    def __str__(self):
        return f'{self.nombre_completo} ({self.username})'

    def get_full_name(self):
        return self.nombre_completo

    def get_short_name(self):
        return self.nombre_completo.split(' ')[0]

    @property
    def es_cliente(self):
        return hasattr(self, 'cliente')


class Cliente(ModeloBase):
    """Perfil de comprador asociado 1 a 1 a un Usuario."""

    id = models.BigAutoField(primary_key=True, db_column='id_cliente')
    usuario = models.OneToOneField(
        Usuario, on_delete=models.PROTECT, related_name='cliente', db_column='id_usuario'
    )
    nombre = models.CharField(max_length=100)
    apellido = models.CharField(max_length=100)
    ci = models.CharField('CI', max_length=30, unique=True, null=True, blank=True)
    celular = models.CharField(max_length=20)
    departamento = models.CharField(max_length=30, choices=Departamento.choices, default=Departamento.SANTA_CRUZ)
    ciudad = models.CharField(max_length=50, default='Santa Cruz de la Sierra')
    direccion = models.CharField(max_length=255, blank=True)
    latitud = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitud = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    class Meta:
        db_table = 'cliente'
        verbose_name = 'cliente'
        verbose_name_plural = 'clientes'
        ordering = ['apellido', 'nombre']

    def __str__(self):
        return f'{self.nombre} {self.apellido}'

    def save(self, *args, **kwargs):
        # El nombre visible de la cuenta siempre refleja el del perfil
        nombre_completo = f'{self.nombre} {self.apellido}'.strip()
        if self.usuario.nombre_completo != nombre_completo:
            self.usuario.nombre_completo = nombre_completo
            self.usuario.save(update_fields=['nombre_completo', 'actualizado_en'])
        super().save(*args, **kwargs)
