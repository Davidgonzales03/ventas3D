from decimal import Decimal

from django.contrib.auth.models import Group, Permission
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.catalogo.models import Categoria, Marca, UnidadMedida
from apps.core.choices import Departamento
from apps.inventario.models import Almacen
from apps.roles.models import RolDetalle
from apps.roles.services import asegurar_rol_administrador
from apps.ventas.models import Flota, TarifaDepartamento, TarifaDistancia, TerminalBuses

ROLES = {
    'Vendedor': {
        'descripcion': 'Gestiona ventas, preventas, pagos y clientes.',
        'permisos': [
            'catalogo.view_producto', 'catalogo.view_categoria', 'catalogo.view_marca',
            'catalogo.view_unidadmedida', 'catalogo.view_productoimagen', 'catalogo.view_modelo3d',
            'inventario.view_almacen', 'inventario.view_controlproducto',
            'usuarios.view_cliente',
            'ventas.view_notaventa', 'ventas.change_notaventa', 'ventas.view_detalleventa',
            'ventas.view_preventa', 'ventas.change_preventa', 'ventas.view_detallepreventa',
            'ventas.convertir_preventa', 'ventas.view_tarifadepartamento', 'ventas.view_tarifadistancia',
            'ventas.view_devolucion', 'ventas.resolver_devolucion', 'ventas.view_productodaniado',
            'ventas.view_terminalbuses', 'ventas.view_flota',
            'pagos.view_pago', 'pagos.add_pago', 'pagos.change_pago', 'pagos.verificar_pago',
            'entregas.view_entrega', 'entregas.change_entrega', 'entregas.asignar_repartidor',
            'reportes.ver_dashboard_ventas', 'reportes.ver_dashboard_clientes',
        ],
    },
    'Almacenero': {
        'descripcion': 'Gestiona catálogo, inventario, ingresos, egresos y compras.',
        'permisos': [
            *[f'catalogo.{a}_{m}' for a in ('view', 'add', 'change')
              for m in ('producto', 'categoria', 'marca', 'unidadmedida', 'productoimagen', 'modelo3d')],
            *[f'inventario.{a}_{m}' for a in ('view', 'add', 'change')
              for m in ('almacen', 'controlproducto', 'ingreso', 'detalleingreso', 'egreso', 'detalleegreso')],
            *[f'compras.{a}_{m}' for a in ('view', 'add', 'change')
              for m in ('proveedor', 'notacompra', 'detallecompra')],
            'ventas.view_productodaniado', 'ventas.change_productodaniado',
            'reportes.ver_dashboard_inventario',
        ],
    },
    'Repartidor': {
        'descripcion': 'Realiza las entregas y registra el cobro en efectivo contra entrega.',
        'permisos': [
            'entregas.view_entrega', 'entregas.change_entrega', 'entregas.despachar_entrega',
            'ventas.view_notaventa', 'ventas.view_detalleventa',
            'pagos.view_pago', 'pagos.add_pago',
            'reportes.ver_dashboard_entregas',
        ],
    },
}

CATEGORIAS = [
    ('Laptops', 'Portátiles para trabajo, estudio y gaming'),
    ('Computadoras de escritorio', 'PCs armadas y equipos todo en uno'),
    ('Monitores', 'Monitores para oficina, diseño y gaming'),
    ('Componentes', 'Procesadores, tarjetas gráficas, memorias RAM, placas madre'),
    ('Almacenamiento', 'Discos SSD, HDD y memorias externas'),
    ('Periféricos', 'Teclados, mouse y accesorios'),
    ('Audio', 'Audífonos, parlantes y micrófonos'),
    ('Redes', 'Routers, switches y adaptadores'),
]

MARCAS = [
    ('ASUS', 'Taiwán'), ('Lenovo', 'China'), ('HP', 'Estados Unidos'), ('Dell', 'Estados Unidos'),
    ('Acer', 'Taiwán'), ('MSI', 'Taiwán'), ('Apple', 'Estados Unidos'), ('Samsung', 'Corea del Sur'),
    ('LG', 'Corea del Sur'), ('Logitech', 'Suiza'), ('Razer', 'Estados Unidos'), ('Corsair', 'Estados Unidos'),
    ('HyperX', 'Estados Unidos'), ('Kingston', 'Estados Unidos'), ('TP-Link', 'China'),
]

UNIDADES = [('Unidad', 'u'), ('Caja', 'cja'), ('Paquete', 'paq')]

# Valores de ejemplo: se ajustan desde el panel
TARIFAS_DEPARTAMENTO = {
    Departamento.SANTA_CRUZ: ('30', 1),  # otras ciudades del departamento (Montero, Warnes...)
    Departamento.COCHABAMBA: ('40', 2),
    Departamento.LA_PAZ: ('50', 3),
    Departamento.CHUQUISACA: ('50', 3),
    Departamento.ORURO: ('50', 3),
    Departamento.POTOSI: ('55', 4),
    Departamento.TARIJA: ('55', 4),
    Departamento.BENI: ('60', 4),
    Departamento.PANDO: ('70', 5),
}

TARIFAS_DISTANCIA = [('0', '3', '10'), ('3', '6', '15'), ('6', '10', '20'), ('10', '15', '30')]

# Envíos a otros departamentos: la encomienda sale de la Terminal Bimodal de Santa Cruz en una flota y se recoge
# en la terminal de destino con el carnet. Direcciones según directorios públicos (2026): verificarlas en el panel.
TERMINALES = [
    (Departamento.LA_PAZ, 'La Paz', 'Terminal de Buses La Paz', 'Av. Perú esq. Av. Uruguay, zona Challapampa'),
    (Departamento.COCHABAMBA, 'Cochabamba', 'Terminal de Buses Cochabamba', 'Av. Ayacucho esq. Av. Aroma'),
    (Departamento.ORURO, 'Oruro', 'Nueva Terminal de Buses de Oruro', 'Av. Circunvalación entre Gregorio Reynolds y Campo Jordán'),
    (Departamento.POTOSI, 'Potosí', 'Terminal de Buses de Potosí', 'Av. Las Banderas s/n, zona Las Lecherías'),
    (Departamento.CHUQUISACA, 'Sucre', 'Terminal de Buses de Sucre', 'Av. Ostria Gutiérrez'),
    (Departamento.TARIJA, 'Tarija', 'Terminal de Buses de Tarija', 'Av. Víctor Paz Estenssoro'),
    (Departamento.TARIJA, 'Yacuiba', 'Terminal de Buses de Yacuiba', ''),
    (Departamento.BENI, 'Trinidad', 'Nueva Terminal de Buses de Trinidad', 'Av. Panamericana s/n, zona Nueva Trinidad'),
]

# Flota y ciudades de las terminales donde entrega encomiendas
FLOTAS = {
    'Trans Copacabana S.A.': ('76768211', ['La Paz', 'Cochabamba', 'Oruro', 'Potosí', 'Sucre', 'Tarija', 'Trinidad']),
    'Flota Bolívar': ('3625543', ['La Paz', 'Cochabamba', 'Sucre', 'Potosí', 'Yacuiba', 'Trinidad']),
    'El Dorado': ('3625489', ['La Paz', 'Cochabamba', 'Sucre']),
    'Copacabana': ('3465409', ['La Paz', 'Cochabamba', 'Oruro']),
}


class Command(BaseCommand):
    help = 'Carga los datos iniciales: roles, catálogos base, tienda y tarifas de envío (idempotente).'

    @transaction.atomic
    def handle(self, *args, **options):
        asegurar_rol_administrador()
        self._roles()
        self._catalogos()
        self._tienda()
        self._tarifas()
        self._terminales_y_flotas()
        self.stdout.write(self.style.SUCCESS('Datos iniciales cargados.'))

    def _roles(self):
        for nombre, datos in ROLES.items():
            rol, creado = Group.objects.get_or_create(name=nombre)
            RolDetalle.objects.update_or_create(rol=rol, defaults={'descripcion': datos['descripcion']})
            if creado:  # no pisar cambios que el administrador haya hecho después
                rol.permissions.set(self._permisos(datos['permisos']))
            self.stdout.write(f'  Rol {nombre}: {"creado" if creado else "ya existía"}')

    def _permisos(self, claves):
        permisos = []
        for clave in claves:
            app_label, codename = clave.split('.')
            permisos.append(Permission.objects.get(content_type__app_label=app_label, codename=codename))
        return permisos

    def _catalogos(self):
        for nombre, descripcion in CATEGORIAS:
            Categoria.objects.get_or_create(nombre=nombre, defaults={'descripcion': descripcion})
        for nombre, origen in MARCAS:
            Marca.objects.get_or_create(nombre=nombre, defaults={'origen': origen})
        for nombre, abreviatura in UNIDADES:
            UnidadMedida.objects.get_or_create(nombre=nombre, defaults={'abreviatura': abreviatura})
        self.stdout.write(f'  {len(CATEGORIAS)} categorías, {len(MARCAS)} marcas, {len(UNIDADES)} unidades')

    def _tienda(self):
        Almacen.objects.get_or_create(
            nombre='Tienda Central',
            defaults={
                'ubicacion': '4to anillo, Santa Cruz de la Sierra',
                # Coordenadas aproximadas: ajustarlas a la ubicación exacta desde el panel
                'latitud': Decimal('-17.783300'),
                'longitud': Decimal('-63.182100'),
                'es_tienda': True,
            },
        )
        self.stdout.write('  Almacén "Tienda Central"')

    def _tarifas(self):
        for departamento, (costo, dias) in TARIFAS_DEPARTAMENTO.items():
            TarifaDepartamento.objects.get_or_create(
                departamento=departamento, defaults={'costo': Decimal(costo), 'dias_estimados': dias}
            )
        for desde, hasta, costo in TARIFAS_DISTANCIA:
            TarifaDistancia.objects.get_or_create(
                km_desde=Decimal(desde), km_hasta=Decimal(hasta), defaults={'costo': Decimal(costo)}
            )
        self.stdout.write('  Tarifas de envío por departamento y por distancia')

    def _terminales_y_flotas(self):
        terminales = {}
        for departamento, ciudad, nombre, direccion in TERMINALES:
            terminal, _ = TerminalBuses.objects.get_or_create(
                nombre=nombre, ciudad=ciudad, defaults={'departamento': departamento, 'direccion': direccion}
            )
            terminales[ciudad] = terminal
        for nombre, (telefono, ciudades) in FLOTAS.items():
            flota, creada = Flota.objects.get_or_create(nombre=nombre, defaults={'telefono': telefono})
            if creada:  # no pisar las terminales que el administrador haya cambiado
                flota.terminales.set([terminales[c] for c in ciudades])
        self.stdout.write(f'  {len(TERMINALES)} terminales de buses, {len(FLOTAS)} flotas')
