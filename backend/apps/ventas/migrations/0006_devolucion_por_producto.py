"""Devolución por producto dañado, con reembolso por QR para envíos a otro departamento y plazo para devolver.

Las devoluciones que ya existían eran del pedido completo: se les crean las líneas con todos los productos
del pedido y se respeta el monto que ya se les calculó. Su plazo para devolver se cuenta desde su reporte.
"""

from datetime import timedelta

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


def rellenar_existentes(apps, schema_editor):
    Devolucion = apps.get_model('ventas', 'Devolucion')
    DetalleDevolucion = apps.get_model('ventas', 'DetalleDevolucion')
    dias = settings.VENTAS['DIAS_PARA_DEVOLVER']
    for devolucion in Devolucion.objects.all():
        devolucion.fecha_limite = devolucion.creado_en + timedelta(days=dias)
        devolucion.save(update_fields=['fecha_limite'])
        DetalleDevolucion.objects.bulk_create([
            DetalleDevolucion(
                devolucion=devolucion, detalle_venta=detalle, cantidad=detalle.cantidad, precio_unitario=detalle.precio_unitario
            )
            for detalle in devolucion.venta.detalles.all()
        ])


class Migration(migrations.Migration):

    dependencies = [
        ('ventas', '0005_permisos_devoluciones'),
    ]

    operations = [
        migrations.AlterModelOptions(
            name='devolucion',
            options={
                'ordering': ['-creado_en'],
                'permissions': [('resolver_devolucion', 'Reembolsar o rechazar devoluciones')],
                'verbose_name': 'devolución',
                'verbose_name_plural': 'devoluciones',
            },
        ),
        migrations.AlterField(
            model_name='devolucion',
            name='estado',
            field=models.CharField(
                choices=[('SOLICITADA', 'Solicitada'), ('REEMBOLSADA', 'Reembolsada'), ('RECHAZADA', 'Rechazada'), ('VENCIDA', 'Vencida')],
                default='SOLICITADA',
                max_length=20,
            ),
        ),
        migrations.AlterField(
            model_name='devolucion',
            name='monto_reembolso',
            field=models.DecimalField(
                decimal_places=2, help_text='Porcentaje del precio de los productos dañados (sin envío)', max_digits=12
            ),
        ),
        migrations.AddField(
            model_name='devolucion',
            name='metodo_reembolso',
            field=models.CharField(
                choices=[('EFECTIVO', 'Efectivo en tienda'), ('QR', 'Pago por QR')], default='EFECTIVO', max_length=20
            ),
        ),
        migrations.AddField(
            model_name='devolucion',
            name='qr_cobro',
            field=models.ImageField(
                blank=True,
                help_text='Envío a otro departamento: QR donde la tienda le paga el reembolso',
                null=True,
                upload_to='devoluciones/qr/',
                verbose_name='QR de cobro del cliente',
            ),
        ),
        migrations.AddField(
            model_name='devolucion',
            name='fecha_limite',
            field=models.DateTimeField(null=True),
        ),
        migrations.AddField(
            model_name='devolucion',
            name='guia_envio',
            field=models.CharField(
                blank=True,
                help_text='Flota y número de encomienda con que el cliente lo mandó',
                max_length=120,
                verbose_name='guía del envío de vuelta',
            ),
        ),
        migrations.AddField(
            model_name='devolucion',
            name='fecha_envio_cliente',
            field=models.DateTimeField(blank=True, null=True, verbose_name='fecha en que el cliente lo envió'),
        ),
        migrations.AddField(
            model_name='devolucion',
            name='costo_flete',
            field=models.DecimalField(
                blank=True, decimal_places=2, help_text='Flete del envío de vuelta que pagó la tienda', max_digits=12, null=True
            ),
        ),
        migrations.AddField(
            model_name='devolucion',
            name='comprobante_reembolso',
            field=models.FileField(
                blank=True, help_text='Comprobante del pago QR al cliente', null=True, upload_to='devoluciones/comprobantes/'
            ),
        ),
        migrations.AddConstraint(
            model_name='devolucion',
            constraint=models.CheckConstraint(
                condition=models.Q(('costo_flete__isnull', True), ('costo_flete__gte', 0), _connector='OR'),
                name='ck_devolucion_flete',
            ),
        ),
        migrations.CreateModel(
            name='DetalleDevolucion',
            fields=[
                ('id', models.BigAutoField(db_column='id_detalle_devolucion', primary_key=True, serialize=False)),
                ('cantidad', models.PositiveIntegerField()),
                ('precio_unitario', models.DecimalField(decimal_places=2, help_text='El que pagó el cliente', max_digits=12)),
                (
                    'devolucion',
                    models.ForeignKey(
                        db_column='id_devolucion',
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name='detalles',
                        to='ventas.devolucion',
                    ),
                ),
                (
                    'detalle_venta',
                    models.ForeignKey(
                        db_column='id_detalle_venta',
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name='devoluciones',
                        to='ventas.detalleventa',
                    ),
                ),
            ],
            options={
                'verbose_name': 'producto devuelto',
                'verbose_name_plural': 'productos devueltos',
                'db_table': 'detalle_devolucion',
                'constraints': [
                    models.UniqueConstraint(fields=('devolucion', 'detalle_venta'), name='uq_detalle_devolucion'),
                    models.CheckConstraint(condition=models.Q(('cantidad__gt', 0)), name='ck_detalle_devolucion_cantidad'),
                ],
            },
        ),
        migrations.RunPython(rellenar_existentes, migrations.RunPython.noop),
    ]
