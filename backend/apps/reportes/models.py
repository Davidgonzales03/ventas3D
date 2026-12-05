from django.db import models

# Permiso de cada dashboard (se asignan por rol desde "Roles y permisos")
PERMISOS_DASHBOARD = {
    'ventas': 'reportes.ver_dashboard_ventas',
    'inventario': 'reportes.ver_dashboard_inventario',
    'entregas': 'reportes.ver_dashboard_entregas',
    'compras': 'reportes.ver_dashboard_compras',
    'clientes': 'reportes.ver_dashboard_clientes',
}


class Reporte(models.Model):
    """Sin tabla (managed=False): solo existe para colgar los permisos de reportes y dashboards."""

    class Meta:
        managed = False
        default_permissions = ()
        permissions = [
            ('ver_reportes', 'Ver reportes y dashboard'),
            ('ver_dashboard_ventas', 'Ver dashboard de ventas'),
            ('ver_dashboard_inventario', 'Ver dashboard de inventario'),
            ('ver_dashboard_entregas', 'Ver dashboard de entregas'),
            ('ver_dashboard_compras', 'Ver dashboard de compras'),
            ('ver_dashboard_clientes', 'Ver dashboard de clientes y pagos'),
        ]
