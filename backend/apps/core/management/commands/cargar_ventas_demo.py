"""Historial de ventas de demostración (unos 3 meses) para que el dashboard y los reportes tengan datos.

Todo pasa por los servicios reales (pedido, pago, preparación, entrega), y después se "envejecen" las fechas.
El stock vendido se repone antes con compras a proveedores de demostración, así el stock final no cambia.
Requiere `manage.py cargar_demo` y/o `cargar_redragon` (usa sus productos activos). Con --borrar se elimina todo lo generado y el stock queda como estaba.
"""

import io
import random
import secrets
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from PIL import Image, ImageDraw

from apps.catalogo.models import Producto
from apps.compras import services as compras
from apps.compras.models import NotaCompra, Proveedor
from apps.core.choices import Departamento, MetodoPago, TipoEntrega
from apps.core.errors import ErrorNegocio
from apps.entregas.models import Entrega
from apps.inventario.models import Almacen
from apps.inventario.services import bloquear_control, devolver_a_almacenes, restar_stock
from apps.pagos import services as pagos
from apps.pagos.models import Pago
from apps.usuarios.models import Cliente
from apps.usuarios.services import registrar_cliente
from apps.ventas import services as ventas
from apps.ventas.models import NotaVenta, Preventa, TerminalBuses

DOMINIO = 'emsertec.demo'
OBSERVACION = 'Generado por manage.py cargar_ventas_demo'
REPARTIDOR = 'demo.repartidor'
DIAS = 90

CLIENTES = [
    ('Mariana', 'Rojas Suárez'), ('Diego', 'Fernández Paz'), ('Valeria', 'Gutiérrez Añez'), ('Luis Fernando', 'Méndez Rivero'),
    ('Camila', 'Justiniano Vaca'), ('Jorge', 'Quiroga Salvatierra'), ('Andrea', 'Vargas Montaño'), ('Rodrigo', 'Saucedo Ribera'),
    ('Paola', 'Céspedes Hurtado'), ('Marcelo', 'Antelo Banzer'),
]
PROVEEDORES = [
    ('Distribuidora Tecnológica Oriente SRL', 'Patricia Áñez', '77310021'),
    ('Importadora Andina de Computación', 'Ramiro Choque', '72215580'),
]
CALLES = ['Av. Banzer', 'Av. Cristo Redentor', 'Av. Alemana', 'Av. Beni', 'Av. Santos Dumont', 'Av. Piraí', 'Av. Roca y Coronado', 'Av. Mutualista']


def _productos_demo():
    """Productos activos de las cargas de demostración (DEMO-* y el catálogo Redragon RD-*)."""
    return Producto.objects.filter(Q(codigo__startswith='DEMO-') | Q(codigo__startswith='RD-'), estado=Producto.Estado.ACTIVO)


def _comprobante(monto, referencia):
    """Imagen tipo captura de transferencia, para el comprobante QR en revisión."""
    imagen = Image.new('RGB', (540, 760), '#f4f6f8')
    dibujo = ImageDraw.Draw(imagen)
    dibujo.rectangle((0, 0, 540, 120), fill='#0b5394')
    dibujo.text((30, 40), 'BANCO DEMO · Transferencia QR', fill='white', font_size=26)
    lineas = [('Estado', 'Exitosa'), ('Monto', f'Bs {monto:,.2f}'), ('Destino', 'EMSERTEC'), ('Referencia', referencia), ('Fecha', timezone.localtime().strftime('%d/%m/%Y %H:%M'))]
    for i, (etiqueta, valor) in enumerate(lineas):
        y = 170 + i * 100
        dibujo.text((30, y), etiqueta, fill='#6b7280', font_size=22)
        dibujo.text((30, y + 32), valor, fill='#111827', font_size=30)
    salida = io.BytesIO()
    imagen.save(salida, 'PNG')
    return SimpleUploadedFile(f'comprobante-{referencia}.png', salida.getvalue(), content_type='image/png')


class Command(BaseCommand):
    help = 'Genera (o con --borrar elimina) unos 3 meses de ventas, pagos, entregas, compras y preventas de demostración.'

    def add_arguments(self, parser):
        parser.add_argument('--borrar', action='store_true', help='Elimina todo lo generado por este comando')

    def handle(self, *args, **opciones):
        if opciones['borrar']:
            self._borrar()
        else:
            self._cargar()

    # ------------------------------------------------------------------ Carga

    @transaction.atomic
    def _cargar(self):
        if Cliente.objects.filter(usuario__email__endswith=f'@{DOMINIO}').exists():
            raise CommandError('Ya hay ventas de demostración. Bórralas primero con --borrar.')
        self.admin = get_user_model().objects.filter(is_superuser=True, is_active=True).first()
        if self.admin is None:
            raise CommandError('Crea primero un superusuario.')
        self.azar = random.Random(2026)
        self.ahora = timezone.now()
        self.tienda = Almacen.objects.get(es_tienda=True)
        productos = list(_productos_demo().filter(es_preventa=False))
        if not productos:
            raise CommandError('Primero carga los productos: manage.py cargar_demo y/o cargar_redragon')

        clientes = [self._cliente(nombre, apellido, i) for i, (nombre, apellido) in enumerate(CLIENTES, start=1)]
        repartidor = self._repartidor()
        plan = self._planificar(productos, clientes)
        self._reponer_stock(plan)

        conteo = {}
        for pedido in plan:
            estado = self._crear_venta(pedido, repartidor)
            conteo[estado] = conteo.get(estado, 0) + 1
        preventas = self._preventas(clientes)

        resumen = ', '.join(f'{v} {k.lower()}' for k, v in sorted(conteo.items()))
        self.stdout.write(self.style.SUCCESS(f'{len(plan)} pedidos de demostración ({resumen}), {preventas} preventas y {len(PROVEEDORES)} compras.'))

    def _cliente(self, nombre, apellido, numero):
        usuario = registrar_cliente({
            'nombre': nombre, 'apellido': apellido, 'correo': f'cliente{numero}@{DOMINIO}', 'password': secrets.token_urlsafe(18),
            'celular': f'7{self.azar.randint(1000000, 9999999)}', 'departamento': Departamento.SANTA_CRUZ,
            'ciudad': 'Santa Cruz de la Sierra', 'direccion': f'{self.azar.choice(CALLES)} #{self.azar.randint(100, 2999)}',
        })
        usuario.set_unusable_password()  # cuentas de muestra: no se puede ingresar con ellas
        usuario.save(update_fields=['password'])
        return usuario

    def _repartidor(self):
        usuario = get_user_model().objects.create(username=REPARTIDOR, email=f'repartidor@{DOMINIO}', nombre_completo='Carlos Repartidor (demo)', is_staff=True)
        usuario.set_unusable_password()
        usuario.save(update_fields=['password'])
        usuario.groups.add(Group.objects.get(name='Repartidor'))
        return usuario

    def _planificar(self, productos, clientes):
        """Lista de pedidos con fecha (más ventas en las últimas semanas), productos, entrega, pago y hasta dónde llega."""
        populares = sorted(productos, key=lambda p: p.precio_venta)[: max(4, len(productos) // 2)]
        plan = []
        for dia in range(DIAS, -1, -1):
            for _ in range(self.azar.choices([0, 1, 2, 3], weights=[4, 4, 2, 1] if dia > 30 else [2, 4, 3, 2])[0]):
                fecha = self.ahora - timedelta(days=dia, hours=self.azar.randint(0, 9), minutes=self.azar.randint(0, 59))
                cantidad_lineas = self.azar.choices([1, 2, 3], weights=[6, 3, 1])[0]
                elegidos = self.azar.sample(populares if self.azar.random() < 0.7 else productos, k=cantidad_lineas)
                tipo = self.azar.choices(list(TipoEntrega), weights=[5, 4, 2])[0]
                metodo = MetodoPago.QR if tipo == TipoEntrega.ENVIO_DEPARTAMENTAL or self.azar.random() < 0.6 else MetodoPago.EFECTIVO
                if dia == 0:
                    final = self.azar.choice(['REVISION', 'CONFIRMADA', 'EN_PREPARACION'])
                elif dia <= 2:
                    final = self.azar.choice(['CONFIRMADA', 'EN_PREPARACION', 'ENVIADA', 'ENTREGADA'])
                else:
                    final = 'CANCELADA' if self.azar.random() < 0.06 else 'ENTREGADA'
                if final == 'REVISION':
                    metodo = MetodoPago.QR
                if final == 'ENVIADA' and tipo == TipoEntrega.RETIRO_TIENDA:
                    final = 'EN_PREPARACION'
                plan.append({
                    'fecha': fecha, 'cliente': self.azar.choice(clientes), 'tipo': tipo, 'metodo': metodo, 'final': final,
                    'lineas': [{'producto_id': p.pk, 'cantidad': self.azar.choices([1, 2], weights=[5, 1])[0]} for p in elegidos],
                })
        return plan

    def _reponer_stock(self, plan):
        """Compras (hace ~3 meses) que suman exactamente lo que se venderá: el stock termina igual que antes."""
        unidades = {}
        for pedido in plan:
            if pedido['final'] != 'CANCELADA':
                for linea in pedido['lineas']:
                    unidades[linea['producto_id']] = unidades.get(linea['producto_id'], 0) + linea['cantidad']
        ids = sorted(unidades)
        mitad = len(ids) // 2
        for i, (empresa, contacto, telefono) in enumerate(PROVEEDORES):
            proveedor = Proveedor.objects.create(empresa=empresa, contacto=contacto, telefono=telefono, correo=f'ventas{i + 1}@{DOMINIO}', direccion='Santa Cruz de la Sierra')
            grupo = ids[:mitad] if i == 0 else ids[mitad:]
            if not grupo:
                continue
            precios = {p.pk: p.precio_compra or (p.precio_venta * Decimal('0.75')).quantize(Decimal('1')) for p in Producto.objects.filter(pk__in=grupo)}
            compras.crear_compra(self.admin, {
                'proveedor_id': proveedor.pk,
                'fecha': self.ahora - timedelta(days=DIAS + 5 - i * 2),
                'observacion': OBSERVACION,
                'actualizar_precio_compra': False,
                'detalles': [{'producto_id': pid, 'almacen_id': self.tienda.pk, 'cantidad': unidades[pid], 'precio_unitario': precios[pid]} for pid in grupo],
            })

    def _envio(self, pedido):
        cliente = pedido['cliente'].cliente
        envio = {'tipo_entrega': pedido['tipo'], 'nombre_receptor': f'{cliente.nombre} {cliente.apellido}', 'telefono_receptor': cliente.celular}
        if pedido['tipo'] == TipoEntrega.DOMICILIO_CIUDAD:
            envio |= {
                'direccion': f'{self.azar.choice(CALLES)} #{self.azar.randint(100, 2999)}',
                'latitud': (self.tienda.latitud + Decimal(self.azar.uniform(-0.04, 0.04))).quantize(Decimal('0.000001')),
                'longitud': (self.tienda.longitud + Decimal(self.azar.uniform(-0.04, 0.04))).quantize(Decimal('0.000001')),
            }
        elif pedido['tipo'] == TipoEntrega.ENVIO_DEPARTAMENTAL:
            # Una terminal con flotas y una de las flotas que llegan a ella; recoge con su carnet
            terminal = self.azar.choice([t for t in TerminalBuses.objects.filter(activo=True).prefetch_related('flotas') if t.flotas.exists()])
            flota = self.azar.choice([f for f in terminal.flotas.all() if f.activo])
            envio |= {'terminal_id': terminal.pk, 'flota_id': flota.pk, 'ci_receptor': str(self.azar.randint(3000000, 9999999))}
        return envio

    def _crear_venta(self, pedido, repartidor):
        datos = {'lineas': pedido['lineas'], 'envio': self._envio(pedido), 'metodo_pago': pedido['metodo']}
        try:
            venta = ventas.crear_pedido(pedido['cliente'], datos)
        except ErrorNegocio:
            # Sin tarifa para ese destino: se retira en tienda
            pedido['tipo'] = TipoEntrega.RETIRO_TIENDA
            datos['envio'] = self._envio(pedido)
            venta = ventas.crear_pedido(pedido['cliente'], datos)
        final = pedido['final']

        if final == 'CANCELADA':
            ventas.anular_venta(self.admin, venta.pk, 'El cliente desistió de la compra.')
        elif final == 'REVISION':
            pagos.enviar_comprobante(pedido['cliente'], _comprobante(venta.monto_total, f'{self.azar.randint(10**7, 10**8 - 1)}'), venta_id=venta.pk, referencia_bancaria='Transferencia QR')
        else:
            if pedido['metodo'] == MetodoPago.QR:
                pago = Pago.objects.create(venta=venta, monto=venta.monto_total, metodo=MetodoPago.QR, referencia_bancaria=f'{self.azar.randint(10**7, 10**8 - 1)}', estado=Pago.Estado.PENDIENTE)
                pagos.confirmar(pago, self.admin)
            elif final == 'ENTREGADA':
                pagos.registrar_pago_efectivo(self.admin, venta_id=venta.pk, observacion='Cobrado al entregar.')
            retiro = pedido['tipo'] == TipoEntrega.RETIRO_TIENDA
            for paso in ['EN_PREPARACION', 'ENVIADA', 'ENTREGADA']:
                if ['CONFIRMADA', 'EN_PREPARACION', 'ENVIADA', 'ENTREGADA'].index(final) < ['CONFIRMADA', 'EN_PREPARACION', 'ENVIADA', 'ENTREGADA'].index(paso):
                    break
                if paso == 'ENVIADA' and retiro:
                    continue
                ventas.cambiar_estado_venta(self.admin, venta.pk, paso)

        self._envejecer(venta, pedido, repartidor)
        return final

    def _envejecer(self, venta, pedido, repartidor):
        """Pone las fechas del pasado en el pedido, sus pagos y su entrega."""
        fecha = pedido['fecha']
        NotaVenta.objects.filter(pk=venta.pk).update(fecha_venta=fecha, creado_en=fecha, **({'fecha_anulacion': fecha + timedelta(hours=5)} if pedido['final'] == 'CANCELADA' else {}))
        Pago.objects.filter(venta=venta).update(fecha_pago=fecha + timedelta(minutes=20), fecha_verificacion=fecha + timedelta(hours=1), creado_en=fecha + timedelta(minutes=20))
        cambios = {'creado_en': fecha, 'fecha_estimada': (fecha + timedelta(days=3 if pedido['tipo'] == TipoEntrega.ENVIO_DEPARTAMENTAL else 1)).date()}
        entrega = Entrega.objects.get(venta=venta)
        if entrega.fecha_despacho:
            cambios['fecha_despacho'] = fecha + timedelta(hours=20)
        if entrega.fecha_entrega:
            cambios['fecha_entrega'] = fecha + timedelta(days=2 if pedido['tipo'] == TipoEntrega.ENVIO_DEPARTAMENTAL else 1)
        if pedido['tipo'] == TipoEntrega.DOMICILIO_CIUDAD and pedido['final'] != 'CANCELADA':
            cambios |= {'repartidor': repartidor, 'fecha_asignacion': fecha + timedelta(hours=2)}
        if pedido['tipo'] == TipoEntrega.ENVIO_DEPARTAMENTAL and entrega.fecha_despacho:
            cambios |= {'empresa_transportadora': self.azar.choice(['Trans Copacabana', 'Bolivia Express', 'Flota El Dorado']), 'numero_guia': f'G-{self.azar.randint(100000, 999999)}'}
        Entrega.objects.filter(pk=entrega.pk).update(**cambios)

    def _preventas(self, clientes):
        """Reservas pagadas de los productos en preventa (para la sección Preventas y la cuenta del cliente)."""
        productos = list(_productos_demo().filter(es_preventa=True))
        creadas = 0
        for i, producto in enumerate(productos * 2):
            cliente = clientes[(i * 3) % len(clientes)]
            preventa = ventas.crear_preventa(cliente, {
                'lineas': [{'producto_id': producto.pk, 'cantidad': 1}],
                'envio': {'tipo_entrega': TipoEntrega.RETIRO_TIENDA},
                'metodo_pago': MetodoPago.QR,
            })
            pago = Pago.objects.create(preventa=preventa, monto=preventa.monto_total, metodo=MetodoPago.QR, estado=Pago.Estado.PENDIENTE)
            pagos.confirmar(pago, self.admin)
            fecha = self.ahora - timedelta(days=self.azar.randint(1, 20), hours=self.azar.randint(0, 9))
            Preventa.objects.filter(pk=preventa.pk).update(fecha_reserva=fecha, creado_en=fecha)
            Pago.objects.filter(preventa=preventa).update(fecha_pago=fecha, fecha_verificacion=fecha + timedelta(hours=1))
            creadas += 1
        return creadas

    # ------------------------------------------------------------------ Borrado

    @transaction.atomic
    def _borrar(self):
        clientes = Cliente.objects.filter(usuario__email__endswith=f'@{DOMINIO}')
        ventas_demo = NotaVenta.objects.filter(cliente__in=clientes)
        for venta in ventas_demo.prefetch_related('detalles'):
            if venta.estado != NotaVenta.Estado.CANCELADA:
                devolver_a_almacenes([(d.control_id, d.cantidad) for d in venta.detalles.all()])
        preventas_demo = Preventa.objects.filter(cliente__in=clientes)
        archivos = [p.comprobante for p in Pago.objects.filter(venta__in=ventas_demo) if p.comprobante]
        Pago.objects.filter(venta__in=ventas_demo).delete()
        Pago.objects.filter(preventa__in=preventas_demo).delete()
        Entrega.objects.filter(venta__in=ventas_demo).delete()
        cantidad = ventas_demo.count()
        ventas_demo.delete()
        preventas_demo.delete()

        compras_demo = NotaCompra.objects.filter(observacion=OBSERVACION)
        for compra in compras_demo.prefetch_related('detalles'):
            if compra.estado != 'ANULADO':
                for detalle in compra.detalles.all():
                    restar_stock(bloquear_control(detalle.control.producto_id, detalle.control.almacen_id), detalle.cantidad)
            compra.detalles.all().delete()
        compras_demo.delete()
        Proveedor.objects.filter(correo__endswith=f'@{DOMINIO}').delete()

        usuarios = [c.usuario for c in clientes.select_related('usuario')]
        clientes.delete()
        for usuario in usuarios:
            usuario.delete()
        get_user_model().objects.filter(username=REPARTIDOR).delete()
        for archivo in archivos:
            archivo.storage.delete(archivo.name)
        self.stdout.write(self.style.SUCCESS(f'{cantidad} pedidos de demostración eliminados; el stock quedó como antes de cargarlos.'))
