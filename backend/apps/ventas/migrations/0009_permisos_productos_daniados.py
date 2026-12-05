from django.contrib.auth.management import create_permissions
from django.db import migrations

# El Almacenero decide el destino de los productos dañados; el Vendedor los consulta.
# En una base nueva estos permisos los asigna seed_inicial.
PERMISOS = {
    'Almacenero': ['view_productodaniado', 'change_productodaniado'],
    'Vendedor': ['view_productodaniado'],
}


def asignar_permisos(apps, schema_editor):
    # Los permisos de un modelo nuevo se crean recién en post_migrate: se crean aquí para poder asignarlos
    app_config = apps.get_app_config('ventas')
    app_config.models_module = True
    create_permissions(app_config, apps=apps, verbosity=0)
    app_config.models_module = None

    Group = apps.get_model('auth', 'Group')
    Permission = apps.get_model('auth', 'Permission')
    for nombre, codenames in PERMISOS.items():
        rol = Group.objects.filter(name=nombre).first()
        if rol:
            rol.permissions.add(*Permission.objects.filter(content_type__app_label='ventas', codename__in=codenames))


def registrar_reembolsados(apps, schema_editor):
    """Las devoluciones ya reembolsadas también pasan a "Productos dañados" (pendientes de destino)."""
    DetalleDevolucion = apps.get_model('ventas', 'DetalleDevolucion')
    ProductoDaniado = apps.get_model('ventas', 'ProductoDaniado')
    detalles = DetalleDevolucion.objects.filter(devolucion__estado='REEMBOLSADA', producto_daniado__isnull=True)
    for detalle in detalles.select_related('detalle_venta__control__producto'):
        producto = detalle.detalle_venta.control.producto
        ProductoDaniado.objects.create(
            detalle_devolucion=detalle, producto=producto, cantidad=detalle.cantidad, costo_unitario=producto.precio_compra,
        )


class Migration(migrations.Migration):

    dependencies = [
        ('ventas', '0008_productos_daniados'),
        ('auth', '0012_alter_user_first_name_max_length'),
        ('contenttypes', '0002_remove_content_type_name'),
    ]

    operations = [
        migrations.RunPython(asignar_permisos, migrations.RunPython.noop),
        migrations.RunPython(registrar_reembolsados, migrations.RunPython.noop),
    ]
