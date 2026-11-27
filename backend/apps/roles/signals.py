from django.apps import apps as django_apps
from django.conf import settings
from django.db.models.signals import post_save

from . import services


def sincronizar_rol_administrador(sender, **kwargs):
    """Tras cada migrate, el rol Administrador recibe todos los permisos (incluidos los de módulos nuevos).

    post_migrate se emite una vez por app; se espera a la última para que ya existan todos los permisos.
    """
    ultima_app = list(django_apps.get_app_configs())[-1]
    if sender.label != ultima_app.label:
        return
    services.asegurar_rol_administrador()


def _superusuario_es_administrador(sender, instance, created, **kwargs):
    # Un superusuario creado con createsuperuser queda también en el rol Administrador
    if instance.is_superuser and not instance.groups.filter(name=services.ROL_ADMINISTRADOR).exists():
        instance.groups.add(services.asegurar_rol_administrador())


def conectar_senales_usuario():
    post_save.connect(
        _superusuario_es_administrador,
        sender=settings.AUTH_USER_MODEL,
        dispatch_uid='roles_superusuario_es_administrador',
    )
