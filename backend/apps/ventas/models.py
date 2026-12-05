from django.conf import settings
from django.db import models
from django.db.models import F, Q
from django.utils import timezone

from apps.catalogo.models import Producto
from apps.core.choices import Departamento, HorarioEntrega, MetodoPago, TipoEntrega
from apps.core.models import VALIDADORES_LATITUD, VALIDADORES_LONGITUD, Anulable, ModeloBase
from apps.inventario.models import ControlProducto
from apps.usuarios.models import Cliente


# ---------------------------------------------------------------- Tarifas de envío

class TarifaDepartamento(ModeloBase):
    """Costo fijo de envío a una ciudad fuera de la ciudad de la tienda, según el departamento."""

    id = models.BigAutoField(primary_key=True, db_column='id_tarifa_departamento')
    departamento = models.CharField(max_length=30, choices=Departamento.choices, unique=True)
    costo = models.DecimalField(max_digits=12, decimal_places=2)
    dias_estimados = models.PositiveSmallIntegerField('días estimados', default=3)
    activo = models.BooleanField(default=True)

    class Meta:
        db_table = 'tarifa_departamento'
        verbose_name = 'tarifa por departamento'
        verbose_name_plural = 'tarifas por departamento'
        ordering = ['departamento']
        constraints = [models.CheckConstraint(condition=Q(costo__gte=0), name='ck_tarifa_departamento_costo')]

    def __str__(self):
        return f'{self.get_departamento_display()}: Bs {self.costo}'


class TarifaDistancia(ModeloBase):
    """Costo de envío a domicilio dentro de la ciudad de la tienda, por tramos de distancia."""

    id = models.BigAutoField(primary_key=True, db_column='id_tarifa_distancia')
    km_desde = models.DecimalField(max_digits=6, decimal_places=2)
    km_hasta = models.DecimalField(max_digits=6, decimal_places=2)
    costo = models.DecimalField(max_digits=12, decimal_places=2)
    activo = models.BooleanField(default=True)

    class Meta:
        db_table = 'tarifa_distancia'
        verbose_name = 'tarifa por distancia'
        verbose_name_plural = 'tarifas por distancia'
        ordering = ['km_desde']
        constraints = [
            models.CheckConstraint(condition=Q(km_desde__gte=0), name='ck_tarifa_distancia_desde'),
            models.CheckConstraint(condition=Q(km_hasta__gt=F('km_desde')), name='ck_tarifa_distancia_rango'),
            models.CheckConstraint(condition=Q(costo__gte=0), name='ck_tarifa_distancia_costo'),
        ]

    def __str__(self):
        return f'{self.km_desde} - {self.km_hasta} km: Bs {self.costo}'


# ---------------------------------------------------------------- Envíos a otros departamentos

class TerminalBuses(ModeloBase):
    """Terminal de buses de otra ciudad donde el cliente recoge su encomienda presentando su carnet."""

    id = models.BigAutoField(primary_key=True, db_column='id_terminal')
    nombre = models.CharField(max_length=150)
    departamento = models.CharField(max_length=30, choices=Departamento.choices)
    ciudad = models.CharField(max_length=60)
    direccion = models.CharField('dirección', max_length=255, blank=True)
    activo = models.BooleanField(default=True)

    class Meta:
        db_table = 'terminal_buses'
        verbose_name = 'terminal de buses'
        verbose_name_plural = 'terminales de buses'
        ordering = ['departamento', 'ciudad', 'nombre']
        constraints = [models.UniqueConstraint(fields=['nombre', 'ciudad'], name='uq_terminal_nombre_ciudad')]

    def __str__(self):
        return f'{self.nombre} ({self.ciudad})'


class Flota(ModeloBase):
    """Empresa de buses que lleva las encomiendas desde la Terminal Bimodal de Santa Cruz a otras terminales."""

    id = models.BigAutoField(primary_key=True, db_column='id_flota')
    nombre = models.CharField(max_length=100, unique=True)
    telefono = models.CharField('teléfono', max_length=30, blank=True)
    terminales = models.ManyToManyField(TerminalBuses, related_name='flotas', blank=True, db_table='flota_terminal')
    activo = models.BooleanField(default=True)

    class Meta:
        db_table = 'flota'
        verbose_name = 'flota'
        verbose_name_plural = 'flotas'
        ordering = ['nombre']

    def __str__(self):
        return self.nombre


# ---------------------------------------------------------------- Datos de envío compartidos

class DatosEnvio(models.Model):
    """Campos de destino compartidos por preventa y entrega."""

    tipo_entrega = models.CharField(max_length=30, choices=TipoEntrega.choices)
    nombre_receptor = models.CharField(max_length=150)
    telefono_receptor = models.CharField('teléfono del receptor', max_length=20)
    departamento_envio = models.CharField(max_length=30, choices=Departamento.choices)
    ciudad_envio = models.CharField(max_length=50)
    direccion_envio = models.CharField('dirección de envío', max_length=255, blank=True)
    latitud = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True, validators=VALIDADORES_LATITUD
    )
    longitud = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True, validators=VALIDADORES_LONGITUD
    )
    distancia_km = models.DecimalField(max_digits=7, decimal_places=2, null=True, blank=True)
    # Delivery en la ciudad
    referencia = models.CharField(max_length=255, blank=True, help_text='Color de la casa, edificio, piso…')
    horario_preferido = models.CharField(max_length=20, choices=HorarioEntrega.choices, default=HorarioEntrega.CUALQUIERA)
    # Envío a otro departamento: se retira en la terminal con el carnet de quien recibe
    terminal = models.ForeignKey(
        TerminalBuses, on_delete=models.PROTECT, null=True, blank=True, related_name='+', db_column='id_terminal'
    )
    flota = models.ForeignKey(Flota, on_delete=models.PROTECT, null=True, blank=True, related_name='+', db_column='id_flota')
    ci_receptor = models.CharField('CI de quien recibe', max_length=20, blank=True)

    class Meta:
        abstract = True


# ---------------------------------------------------------------- Preventa

class Preventa(DatosEnvio, Anulable, ModeloBase):
    """Reserva de un producto aún no disponible. El cliente paga el total al reservar."""

    class Estado(models.TextChoices):
        PENDIENTE_PAGO = 'PENDIENTE_PAGO', 'Pendiente de pago'
        CONFIRMADA = 'CONFIRMADA', 'Confirmada (pagada)'
        CONVERTIDA = 'CONVERTIDA', 'Convertida en venta'
        CANCELADA = 'CANCELADA', 'Cancelada'
        REEMBOLSADA = 'REEMBOLSADA', 'Reembolsada'

    id = models.BigAutoField(primary_key=True, db_column='id_preventa')
    fecha_reserva = models.DateTimeField(default=timezone.now)
    fecha_estimada = models.DateField('fecha estimada de llegada', null=True, blank=True)
    monto_subtotal = models.DecimalField(max_digits=12, decimal_places=2)
    costo_envio = models.DecimalField('costo de envío', max_digits=12, decimal_places=2, default=0)
    monto_total = models.DecimalField(max_digits=12, decimal_places=2)
    metodo_pago = models.CharField('método de pago', max_length=20, choices=MetodoPago.choices)
    estado = models.CharField(max_length=30, choices=Estado.choices, default=Estado.PENDIENTE_PAGO)
    cliente = models.ForeignKey(Cliente, on_delete=models.PROTECT, related_name='preventas', db_column='id_cliente')
    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='preventas_gestionadas',
        db_column='id_usuario',
        help_text='Personal que gestionó la preventa',
    )

    class Meta:
        db_table = 'preventa'
        verbose_name = 'preventa'
        verbose_name_plural = 'preventas'
        ordering = ['-fecha_reserva']
        permissions = [('convertir_preventa', 'Convertir preventa en venta')]
        constraints = [
            models.CheckConstraint(
                condition=Q(monto_subtotal__gte=0) & Q(costo_envio__gte=0) & Q(monto_total__gte=0),
                name='ck_preventa_montos',
            ),
        ]

    def __str__(self):
        return f'Preventa {self.codigo}'

    @property
    def codigo(self):
        return f'P-{self.pk:06d}'


class DetallePreventa(models.Model):
    id = models.BigAutoField(primary_key=True, db_column='id_detalle_preventa')
    preventa = models.ForeignKey(
        Preventa, on_delete=models.CASCADE, related_name='detalles', db_column='id_preventa'
    )
    producto = models.ForeignKey(
        Producto, on_delete=models.PROTECT, related_name='detalles_preventa', db_column='id_producto'
    )
    cantidad = models.PositiveIntegerField()
    precio_unitario = models.DecimalField(max_digits=12, decimal_places=2)

    class Meta:
        db_table = 'detalle_preventa'
        verbose_name = 'detalle de preventa'
        verbose_name_plural = 'detalles de preventa'
        constraints = [
            models.UniqueConstraint(fields=['preventa', 'producto'], name='uq_detalle_preventa'),
            models.CheckConstraint(condition=Q(cantidad__gt=0), name='ck_detalle_preventa_cantidad'),
            models.CheckConstraint(condition=Q(precio_unitario__gte=0), name='ck_detalle_preventa_precio'),
        ]

    @property
    def subtotal(self):
        return self.precio_unitario * self.cantidad


# ---------------------------------------------------------------- Nota de venta

class NotaVenta(Anulable, ModeloBase):
    class Estado(models.TextChoices):
        PENDIENTE = 'PENDIENTE', 'Pendiente'
        CONFIRMADA = 'CONFIRMADA', 'Confirmada'
        EN_PREPARACION = 'EN_PREPARACION', 'En preparación'
        ENVIADA = 'ENVIADA', 'Enviada'
        ENTREGADA = 'ENTREGADA', 'Entregada'
        CANCELADA = 'CANCELADA', 'Cancelada'

    class EstadoPago(models.TextChoices):
        PENDIENTE = 'PENDIENTE', 'Pendiente'
        PAGADO = 'PAGADO', 'Pagado'
        REEMBOLSADO = 'REEMBOLSADO', 'Reembolsado'

    id = models.BigAutoField(primary_key=True, db_column='id_venta')
    fecha_venta = models.DateTimeField(default=timezone.now)
    monto_subtotal = models.DecimalField(max_digits=12, decimal_places=2)
    costo_envio = models.DecimalField('costo de envío', max_digits=12, decimal_places=2, default=0)
    monto_total = models.DecimalField(max_digits=12, decimal_places=2)
    metodo_pago = models.CharField('método de pago', max_length=20, choices=MetodoPago.choices)
    estado = models.CharField(max_length=20, choices=Estado.choices, default=Estado.PENDIENTE)
    estado_pago = models.CharField(max_length=20, choices=EstadoPago.choices, default=EstadoPago.PENDIENTE)
    cliente = models.ForeignKey(Cliente, on_delete=models.PROTECT, related_name='ventas', db_column='id_cliente')
    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='ventas_gestionadas',
        db_column='id_usuario',
        help_text='Personal que gestionó la venta (la compra online la crea el cliente)',
    )
    preventa = models.OneToOneField(
        Preventa,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='venta',
        db_column='id_preventa',
    )

    class Meta:
        db_table = 'nota_venta'
        verbose_name = 'nota de venta'
        verbose_name_plural = 'notas de venta'
        ordering = ['-fecha_venta']
        permissions = [('anular_venta', 'Anular ventas')]
        constraints = [
            models.CheckConstraint(
                condition=Q(monto_subtotal__gte=0) & Q(costo_envio__gte=0) & Q(monto_total__gte=0),
                name='ck_nota_venta_montos',
            ),
        ]

    def __str__(self):
        return f'Venta {self.codigo}'

    @property
    def codigo(self):
        return f'V-{self.pk:06d}'


class DetalleVenta(models.Model):
    id = models.BigAutoField(primary_key=True, db_column='id_detalle_venta')
    venta = models.ForeignKey(NotaVenta, on_delete=models.CASCADE, related_name='detalles', db_column='id_venta')
    control = models.ForeignKey(
        ControlProducto, on_delete=models.PROTECT, related_name='detalles_venta', db_column='id_control'
    )
    precio_unitario = models.DecimalField(max_digits=12, decimal_places=2)
    cantidad = models.PositiveIntegerField()
    costo_unitario = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True,
        help_text='Precio de compra del producto al venderlo (para la utilidad); vacío si no tenía costo cargado',
    )

    class Meta:
        db_table = 'detalle_venta'
        verbose_name = 'detalle de venta'
        verbose_name_plural = 'detalles de venta'
        constraints = [
            models.UniqueConstraint(fields=['venta', 'control'], name='uq_detalle_venta'),
            models.CheckConstraint(condition=Q(cantidad__gt=0), name='ck_detalle_venta_cantidad'),
            models.CheckConstraint(condition=Q(precio_unitario__gte=0), name='ck_detalle_venta_precio'),
        ]

    @property
    def subtotal(self):
        return self.precio_unitario * self.cantidad


# ---------------------------------------------------------------- Devoluciones

class Devolucion(ModeloBase):
    """Productos de un pedido entregado que llegaron dañados: el cliente los reporta con una foto y la tienda resuelve.

    Solo vuelven a la tienda los productos dañados (DetalleDevolucion); el resto del pedido se queda con el cliente.
    Cuando llegan y se confirma el daño, se reembolsa un porcentaje de su precio (el envío no se reembolsa):
    - Retiro en tienda o delivery en la ciudad: el cliente los trae y recibe el dinero en EFECTIVO.
    - Envío a otro departamento: el cliente los manda por flota "por pagar" (el flete lo paga la tienda)
      y recibe el reembolso por QR en el QR de cobro que subió al reportar.
    Si los productos no llegan (o el cliente no informa que los envió) dentro del plazo, la devolución VENCE.
    El producto dañado no vuelve al stock: ya se descontó al venderlo y no se vende de nuevo.
    """

    class Estado(models.TextChoices):
        SOLICITADA = 'SOLICITADA', 'Solicitada'
        REEMBOLSADA = 'REEMBOLSADA', 'Reembolsada'
        RECHAZADA = 'RECHAZADA', 'Rechazada'
        VENCIDA = 'VENCIDA', 'Vencida'

    class MetodoReembolso(models.TextChoices):
        EFECTIVO = 'EFECTIVO', 'Efectivo en tienda'
        QR = 'QR', 'Pago por QR'

    id = models.BigAutoField(primary_key=True, db_column='id_devolucion')
    venta = models.OneToOneField(NotaVenta, on_delete=models.PROTECT, related_name='devolucion', db_column='id_venta')
    motivo = models.CharField(max_length=500, help_text='Qué daño tiene el producto, según el cliente')
    foto_danio = models.ImageField('foto del daño', upload_to='devoluciones/')
    porcentaje_reembolso = models.DecimalField(max_digits=5, decimal_places=2)
    monto_reembolso = models.DecimalField(
        max_digits=12, decimal_places=2, help_text='Porcentaje del precio de los productos dañados (sin envío)'
    )
    metodo_reembolso = models.CharField(max_length=20, choices=MetodoReembolso.choices, default=MetodoReembolso.EFECTIVO)
    qr_cobro = models.ImageField(
        'QR de cobro del cliente', upload_to='devoluciones/qr/', null=True, blank=True,
        help_text='Envío a otro departamento: QR donde la tienda le paga el reembolso',
    )
    fecha_limite = models.DateTimeField(
        'fecha límite', help_text='Hasta cuándo deben llegar los productos a la tienda (o el cliente informar que los envió)'
    )
    guia_envio = models.CharField(
        'guía del envío de vuelta', max_length=120, blank=True, help_text='Flota y número de encomienda con que el cliente lo mandó'
    )
    fecha_envio_cliente = models.DateTimeField('fecha en que el cliente lo envió', null=True, blank=True)
    costo_flete = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True, help_text='Flete del envío de vuelta que pagó la tienda'
    )
    comprobante_reembolso = models.FileField(
        upload_to='devoluciones/comprobantes/', null=True, blank=True, help_text='Comprobante del pago QR al cliente'
    )
    estado = models.CharField(max_length=20, choices=Estado.choices, default=Estado.SOLICITADA)
    respuesta = models.CharField(
        max_length=255, blank=True, help_text='Estado en que llegó el producto, o motivo del rechazo'
    )
    fecha_resolucion = models.DateTimeField('fecha de resolución', null=True, blank=True)
    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='devoluciones_gestionadas',
        db_column='id_usuario',
        help_text='Personal que resolvió la devolución',
    )

    class Meta:
        db_table = 'devolucion'
        verbose_name = 'devolución'
        verbose_name_plural = 'devoluciones'
        ordering = ['-creado_en']
        permissions = [('resolver_devolucion', 'Reembolsar o rechazar devoluciones')]
        constraints = [
            models.CheckConstraint(condition=Q(monto_reembolso__gte=0), name='ck_devolucion_monto'),
            models.CheckConstraint(
                condition=Q(porcentaje_reembolso__gte=0, porcentaje_reembolso__lte=100), name='ck_devolucion_porcentaje'
            ),
            models.CheckConstraint(
                condition=Q(costo_flete__isnull=True) | Q(costo_flete__gte=0), name='ck_devolucion_flete'
            ),
        ]

    def __str__(self):
        return f'Devolución de {self.venta}'


class DetalleDevolucion(models.Model):
    """Producto (y cuántas unidades) de la venta que llegó dañado y vuelve a la tienda."""

    id = models.BigAutoField(primary_key=True, db_column='id_detalle_devolucion')
    devolucion = models.ForeignKey(Devolucion, on_delete=models.CASCADE, related_name='detalles', db_column='id_devolucion')
    detalle_venta = models.ForeignKey(
        DetalleVenta, on_delete=models.PROTECT, related_name='devoluciones', db_column='id_detalle_venta'
    )
    cantidad = models.PositiveIntegerField()
    precio_unitario = models.DecimalField(max_digits=12, decimal_places=2, help_text='El que pagó el cliente')

    class Meta:
        db_table = 'detalle_devolucion'
        verbose_name = 'producto devuelto'
        verbose_name_plural = 'productos devueltos'
        constraints = [
            models.UniqueConstraint(fields=['devolucion', 'detalle_venta'], name='uq_detalle_devolucion'),
            models.CheckConstraint(condition=Q(cantidad__gt=0), name='ck_detalle_devolucion_cantidad'),
        ]

    @property
    def subtotal(self):
        return self.precio_unitario * self.cantidad


class ProductoDaniado(ModeloBase):
    """Producto dañado que volvió a la tienda por una devolución reembolsada: qué se hace con él.

    No suma al stock vendible (ya se descontó al venderlo). Desde aquí se decide su destino:
    reclamarlo al proveedor por garantía, repararlo (vuelve al stock con un ingreso registrado) o desecharlo.
    """

    class Estado(models.TextChoices):
        PENDIENTE = 'PENDIENTE', 'Pendiente'
        EN_GARANTIA = 'EN_GARANTIA', 'Reclamado al proveedor'
        REPARADO = 'REPARADO', 'Reparado (volvió al stock)'
        DESECHADO = 'DESECHADO', 'Desechado'

    id = models.BigAutoField(primary_key=True, db_column='id_producto_daniado')
    detalle_devolucion = models.OneToOneField(
        DetalleDevolucion, on_delete=models.PROTECT, related_name='producto_daniado', db_column='id_detalle_devolucion'
    )
    producto = models.ForeignKey(Producto, on_delete=models.PROTECT, related_name='daniados', db_column='id_producto')
    cantidad = models.PositiveIntegerField()
    costo_unitario = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True,
        help_text='Precio de compra al recibirlo: lo que se pierde si se desecha',
    )
    estado = models.CharField(max_length=20, choices=Estado.choices, default=Estado.PENDIENTE)
    proveedor = models.ForeignKey(
        'compras.Proveedor', on_delete=models.PROTECT, null=True, blank=True, related_name='garantias',
        db_column='id_proveedor', help_text='A quién se le reclamó la garantía',
    )
    ingreso = models.OneToOneField(
        'inventario.Ingreso', on_delete=models.PROTECT, null=True, blank=True, related_name='producto_reparado',
        db_column='id_ingreso', help_text='Ingreso con que volvió al stock al repararse',
    )
    observacion = models.CharField('observación', max_length=255, blank=True)
    fecha_resolucion = models.DateTimeField('fecha de resolución', null=True, blank=True)
    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True,
        related_name='productos_daniados_gestionados', db_column='id_usuario', help_text='Quién hizo el último cambio',
    )

    class Meta:
        db_table = 'producto_daniado'
        verbose_name = 'producto dañado'
        verbose_name_plural = 'productos dañados'
        ordering = ['-creado_en']
        constraints = [models.CheckConstraint(condition=Q(cantidad__gt=0), name='ck_producto_daniado_cantidad')]

    def __str__(self):
        return f'{self.cantidad} × {self.producto} ({self.get_estado_display()})'

    @property
    def valor(self):
        return (self.costo_unitario or 0) * self.cantidad
