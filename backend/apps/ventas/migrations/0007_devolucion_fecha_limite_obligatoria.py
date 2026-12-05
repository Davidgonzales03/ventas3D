"""fecha_limite pasa a ser obligatoria, una vez rellenada en 0006.

Va en su propia migración (y transacción): en PostgreSQL no se puede alterar la tabla en la misma
transacción en que se insertaron filas con claves foráneas diferidas.
"""

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('ventas', '0006_devolucion_por_producto'),
    ]

    operations = [
        migrations.AlterField(
            model_name='devolucion',
            name='fecha_limite',
            field=models.DateTimeField(
                help_text='Hasta cuándo deben llegar los productos a la tienda (o el cliente informar que los envió)',
                verbose_name='fecha límite',
            ),
        ),
    ]
