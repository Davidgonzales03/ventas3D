from django.contrib.auth.management import create_permissions
from django.db import migrations

# El vendedor revisa las devoluciones (en una base nueva lo asigna seed_inicial)
PERMISOS_VENDEDOR = ['view_devolucion', 'resolver_devolucion']


def asignar_permisos(apps, schema_editor):
    # Los permisos de un modelo nuevo se crean recién en post_migrate: se crean aquí para poder asignarlos
    app_config = apps.get_app_config('ventas')
    app_config.models_module = True
    create_permissions(app_config, apps=apps, verbosity=0)
    app_config.models_module = None

    Group = apps.get_model('auth', 'Group')
    Permission = apps.get_model('auth', 'Permission')
    vendedor = Group.objects.filter(name='Vendedor').first()
    if vendedor:
        vendedor.permissions.add(*Permission.objects.filter(content_type__app_label='ventas', codename__in=PERMISOS_VENDEDOR))


class Migration(migrations.Migration):

    dependencies = [
        ('ventas', '0004_devoluciones'),
        ('auth', '0012_alter_user_first_name_max_length'),
        ('contenttypes', '0002_remove_content_type_name'),
    ]

    operations = [
        migrations.RunPython(asignar_permisos, migrations.RunPython.noop),
    ]
