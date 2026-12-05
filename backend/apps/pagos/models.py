from django.conf import settings
from django.core.serializers.json import DjangoJSONEncoder
from django.core.validators import FileExtensionValidator
from django.db import models
from django.db.models import Q
from django.utils import timezone

from apps.core.choices import MetodoPago
from apps.core.models import ModeloBase
from apps.usuarios.models import Cliente
from apps.ventas.models import NotaVenta, Preventa


class Pago(ModeloBase):
    """Pago de una venta o de una preventa (exactamente una de las dos)."""

    class Estado(models.TextChoices):
        PENDIENTE = 'PENDIENTE', 'Pendiente'
        VERIFICADO = 'VERIFICADO', 'Verificado'
        RECHAZADO = 'RECHAZADO', 'Rechazado'
        REEMBOLSADO = 'REEMBOLSADO', 'Reembolsado'

    id = models.BigAutoField(primary_key=True, db_column='id_pago')
    fecha_pago = models.DateTimeField(default=timezone.now)
    fecha_verificacion = models.DateTimeField('fecha de verificación', null=True, blank=True)
    monto = models.DecimalField(max_digits=12, decimal_places=2)
    metodo = models.CharField('método', max_length=20, choices=MetodoPago.choices)
    comprobante = models.FileField(
        upload_to='pagos/comprobantes/',
        null=True,
        blank=True,
        validators=[FileExtensionValidator(['jpg', 'jpeg', 'png', 'webp', 'pdf'])],
    )
    estado = models.CharField(max_length=20, choices=Estado.choices, default=Estado.PENDIENTE)
    referencia_bancaria = models.CharField(max_length=100, blank=True)
    # Datos de la pasarela Libélula (id de la deuda registrada y URL de pago / QR)
    referencia_externa = models.CharField(max_length=100, blank=True)
    url_pasarela = models.URLField(max_length=500, blank=True)
    observacion = models.CharField('observación', max_length=255, blank=True)
    venta = models.ForeignKey(
        NotaVenta, on_delete=models.PROTECT, null=True, blank=True, related_name='pagos', db_column='id_venta'
    )
    preventa = models.ForeignKey(
        Preventa, on_delete=models.PROTECT, null=True, blank=True, related_name='pagos', db_column='id_preventa'
    )
    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='pagos_verificados',
        db_column='id_usuario',
        help_text='Personal que verificó o registró el pago',
    )

    class Meta:
        db_table = 'pago'
        verbose_name = 'pago'
        verbose_name_plural = 'pagos'
        ordering = ['-fecha_pago']
        permissions = [('verificar_pago', 'Verificar o rechazar pagos')]
        constraints = [
            models.CheckConstraint(
                condition=(
                    Q(venta__isnull=False, preventa__isnull=True) | Q(venta__isnull=True, preventa__isnull=False)
                ),
                name='ck_pago_venta_o_preventa',
            ),
            models.CheckConstraint(condition=Q(monto__gt=0), name='ck_pago_monto'),
        ]

    def __str__(self):
        destino = self.venta or self.preventa
        return f'Pago #{self.pk} de {destino} - Bs {self.monto}'


class IntentoCompra(ModeloBase):
    """Compra por QR que todavía no se pagó: guarda el carrito y la entrega elegidos, pero NO es un pedido.

    No aparta stock ni figura en los pedidos. Recién cuando Libélula confirma el pago se crea el pedido
    (o la preventa) con su pago verificado. Si al pagar ya no hay stock, queda marcado para devolver el dinero.
    """

    class Estado(models.TextChoices):
        PENDIENTE = 'PENDIENTE', 'Esperando el pago'
        COMPLETADO = 'COMPLETADO', 'Pagado: pedido creado'
        PAGADO_SIN_PEDIDO = 'PAGADO_SIN_PEDIDO', 'Pagado sin stock: devolver el dinero'

    id = models.BigAutoField(primary_key=True, db_column='id_intento_compra')
    cliente = models.ForeignKey(Cliente, on_delete=models.CASCADE, related_name='intentos_compra', db_column='id_cliente')
    es_preventa = models.BooleanField(default=False)
    datos = models.JSONField(encoder=DjangoJSONEncoder, help_text='Líneas, envío y método tal como los envió el cliente')
    lineas = models.JSONField(encoder=DjangoJSONEncoder, help_text='Productos con el precio del momento')
    monto_subtotal = models.DecimalField(max_digits=12, decimal_places=2)
    costo_envio = models.DecimalField(max_digits=12, decimal_places=2)
    monto_total = models.DecimalField(max_digits=12, decimal_places=2)
    estado = models.CharField(max_length=20, choices=Estado.choices, default=Estado.PENDIENTE)
    observacion = models.CharField('observación', max_length=255, blank=True)
    venta = models.OneToOneField(
        NotaVenta, on_delete=models.SET_NULL, null=True, blank=True, related_name='intento_compra', db_column='id_venta'
    )
    preventa = models.OneToOneField(
        Preventa, on_delete=models.SET_NULL, null=True, blank=True, related_name='intento_compra', db_column='id_preventa'
    )

    class Meta:
        db_table = 'intento_compra'
        verbose_name = 'compra por pagar'
        verbose_name_plural = 'compras por pagar'
        ordering = ['-creado_en']

    def __str__(self):
        return f'Compra #{self.pk} de {self.cliente} (Bs {self.monto_total})'


class DeudaLibelula(ModeloBase):
    """Cobro registrado en la pasarela Libélula para un pedido o preventa (QR del banco, tarjeta, Tigo Money).

    Mientras está PENDIENTE no cuenta como pago: recién al confirmarse con Libélula se crea el Pago verificado.
    """

    class Estado(models.TextChoices):
        PENDIENTE = 'PENDIENTE', 'Pendiente'
        PAGADA = 'PAGADA', 'Pagada'
        ANULADA = 'ANULADA', 'Anulada'

    id = models.BigAutoField(primary_key=True, db_column='id_deuda_libelula')
    identificador = models.CharField(max_length=80, unique=True, help_text='Identificador enviado a Libélula')
    id_transaccion = models.CharField(max_length=64, blank=True, db_index=True)
    url_pasarela = models.URLField(max_length=500)
    url_qr = models.URLField(max_length=500, blank=True)
    monto = models.DecimalField(max_digits=12, decimal_places=2)
    estado = models.CharField(max_length=20, choices=Estado.choices, default=Estado.PENDIENTE)
    forma_pago = models.CharField(max_length=60, blank=True)
    fecha_pago = models.DateTimeField(null=True, blank=True)
    venta = models.ForeignKey(
        NotaVenta, on_delete=models.CASCADE, null=True, blank=True, related_name='deudas_libelula', db_column='id_venta'
    )
    preventa = models.ForeignKey(
        Preventa, on_delete=models.CASCADE, null=True, blank=True, related_name='deudas_libelula', db_column='id_preventa'
    )
    intento = models.ForeignKey(
        IntentoCompra, on_delete=models.CASCADE, null=True, blank=True, related_name='deudas_libelula', db_column='id_intento_compra'
    )
    pago = models.OneToOneField(
        Pago, on_delete=models.SET_NULL, null=True, blank=True, related_name='deuda_libelula', db_column='id_pago'
    )

    class Meta:
        db_table = 'deuda_libelula'
        verbose_name = 'deuda en Libélula'
        verbose_name_plural = 'deudas en Libélula'
        ordering = ['-creado_en']
        constraints = [
            models.CheckConstraint(
                # Cobra un pedido, una preventa o una compra por pagar (que al pagarse se vuelve pedido o preventa)
                condition=~Q(venta__isnull=False, preventa__isnull=False)
                & (Q(venta__isnull=False) | Q(preventa__isnull=False) | Q(intento__isnull=False)),
                name='ck_deuda_libelula_documento',
            ),
        ]

    def __str__(self):
        return f'Libélula {self.identificador} ({self.get_estado_display()})'


class QrCobro(ModeloBase):
    """QR de la tienda para cobrar sin Libélula: el cliente paga con la app de su banco y sube el comprobante.

    Hay uno solo: se reemplaza desde el panel (por ejemplo, cuando vence). Si vence, deja de mostrarse al cliente
    para que nadie pague a un QR que ya no sirve.
    """

    id = models.BigAutoField(primary_key=True, db_column='id_qr_cobro')
    imagen = models.ImageField(upload_to='pagos/qr_tienda/')
    titular = models.CharField(max_length=120, help_text='A nombre de quién está la cuenta (se muestra al cliente)')
    entidad = models.CharField('banco o billetera', max_length=60, blank=True, help_text='Por ejemplo: Yape, BNB, BCP')
    valido_hasta = models.DateField('válido hasta', null=True, blank=True, help_text='Vacío si el QR no vence')
    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='+',
        db_column='id_usuario',
        help_text='Quién lo cargó por última vez',
    )

    class Meta:
        db_table = 'qr_cobro'
        verbose_name = 'QR de cobro'
        verbose_name_plural = 'QR de cobro'
        default_permissions = ('view', 'change')

    def __str__(self):
        return f'QR de cobro ({self.entidad or "banco"} - {self.titular})'
