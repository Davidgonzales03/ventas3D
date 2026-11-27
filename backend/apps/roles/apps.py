from django.apps import AppConfig
from django.db.models.signals import post_migrate


class RolesConfig(AppConfig):
    name = 'apps.roles'
    verbose_name = 'Roles y permisos'

    def ready(self):
        from . import signals

        post_migrate.connect(signals.sincronizar_rol_administrador, dispatch_uid='roles_sincronizar_admin')
        signals.conectar_senales_usuario()
