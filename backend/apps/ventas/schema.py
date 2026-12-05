from datetime import date
from decimal import Decimal

import strawberry
import strawberry_django
from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.db.models import Q
from strawberry.file_uploads import Upload
from strawberry_django.pagination import OffsetPaginated

from apps.core.enums import DepartamentoEnum, HorarioEntregaEnum, MetodoPagoEnum, TipoEntregaEnum
from apps.core.errors import ErrorNegocio
from apps.core.graphql import MENSAJE_SIN_PERMISO, autenticado, con_permiso, datos_de_input, usuario_actual
from apps.inventario.models import Almacen
from apps.usuarios.models import Cliente

from . import devoluciones, productos_daniados, services
from .models import (
    Devolucion,
    Flota,
    NotaVenta,
    Preventa,
    ProductoDaniado,
    TarifaDepartamento,
    TarifaDistancia,
    TerminalBuses,
)
from .types import (
    CotizacionEnvio,
    DevolucionType,
    ProductoDaniadoType,
    EstadoDevolucionEnum,
    EstadoProductoDaniadoEnum,
    EstadoPagoVentaEnum,
    EstadoPreventaEnum,
    EstadoVentaEnum,
    ItemCarrito,
    NotaVentaType,
    PreventaType,
    RevisionCarrito,
    TarifaDepartamentoType,
    TarifaDistanciaType,
)
from .tipos_envio import FlotaType, TerminalBusesType


def _cliente(info):
    try:
        return usuario_actual(info).cliente
    except Cliente.DoesNotExist:
        raise ErrorNegocio('Esta sección es solo para cuentas de cliente.') from None


# ---------------------------------------------------------------- Inputs

@strawberry.input
class LineaCarritoInput:
    producto_id: strawberry.ID
    cantidad: int


@strawberry.input
class LineaDevolucionInput:
    detalle_id: strawberry.ID = strawberry.field(description='Id del DetalleVenta (producto del pedido)')
    cantidad: int = strawberry.field(description='Unidades dañadas')


@strawberry.input
class EnvioInput:
    tipo_entrega: TipoEntregaEnum
    departamento: DepartamentoEnum | None = None
    ciudad: str | None = None
    direccion: str | None = strawberry.field(default=None, description='Delivery: calle y número')
    latitud: Decimal | None = None
    longitud: Decimal | None = None
    referencia: str | None = strawberry.field(default=None, description='Delivery: color de casa, edificio, piso…')
    horario_preferido: HorarioEntregaEnum | None = None
    terminal_id: strawberry.ID | None = strawberry.field(default=None, description='Envío departamental: terminal de buses')
    flota_id: strawberry.ID | None = strawberry.field(default=None, description='Envío departamental: flota que lo lleva')
    ci_receptor: str | None = strawberry.field(default=None, description='Envío departamental: carnet de quien lo recoge')
    nombre_receptor: str | None = strawberry.field(default=None, description='Por defecto, el cliente')
    telefono_receptor: str | None = strawberry.field(default=None, description='Por defecto, el celular del cliente')


@strawberry.input
class PedidoInput:
    lineas: list[LineaCarritoInput]
    envio: EnvioInput
    metodo_pago: MetodoPagoEnum


@strawberry.input
class TarifaDepartamentoInput:
    departamento: DepartamentoEnum
    costo: Decimal
    dias_estimados: int = 3
    activo: bool = True


@strawberry.input
class ActualizarTarifaDepartamentoInput:
    costo: Decimal | None = strawberry.UNSET
    dias_estimados: int | None = strawberry.UNSET
    activo: bool | None = strawberry.UNSET


@strawberry.input
class TarifaDistanciaInput:
    km_desde: Decimal
    km_hasta: Decimal
    costo: Decimal
    activo: bool = True


@strawberry.input
class ActualizarTarifaDistanciaInput:
    km_desde: Decimal | None = strawberry.UNSET
    km_hasta: Decimal | None = strawberry.UNSET
    costo: Decimal | None = strawberry.UNSET
    activo: bool | None = strawberry.UNSET


@strawberry.input
class TerminalInput:
    nombre: str
    departamento: DepartamentoEnum
    ciudad: str
    direccion: str = ''
    activo: bool = True


@strawberry.input
class ActualizarTerminalInput:
    nombre: str | None = strawberry.UNSET
    departamento: DepartamentoEnum | None = strawberry.UNSET
    ciudad: str | None = strawberry.UNSET
    direccion: str | None = strawberry.UNSET
    activo: bool | None = strawberry.UNSET


@strawberry.input
class FlotaInput:
    nombre: str
    telefono: str = ''
    activo: bool = True
    terminales_ids: list[strawberry.ID] = strawberry.field(default_factory=list)


@strawberry.input
class ActualizarFlotaInput:
    nombre: str | None = strawberry.UNSET
    telefono: str | None = strawberry.UNSET
    activo: bool | None = strawberry.UNSET
    terminales_ids: list[strawberry.ID] | None = strawberry.UNSET


@strawberry.input
class FiltroVenta:
    desde: date | None = None
    hasta: date | None = None
    estado: EstadoVentaEnum | None = None
    estado_pago: EstadoPagoVentaEnum | None = None
    metodo_pago: MetodoPagoEnum | None = None
    cliente_id: strawberry.ID | None = None
    busqueda: str | None = strawberry.field(default=None, description='Nombre, CI o correo del cliente')


@strawberry.input
class FiltroPreventa:
    desde: date | None = None
    hasta: date | None = None
    estado: EstadoPreventaEnum | None = None
    cliente_id: strawberry.ID | None = None
    producto_id: strawberry.ID | None = None


@strawberry.type
class TiendaPublica:
    """Lo que la tienda muestra de sí misma: el punto de retiro y el origen del delivery en el mapa."""

    nombre: str
    ubicacion: str
    latitud: Decimal | None
    longitud: Decimal | None


def _filtro_cliente(busqueda):
    return (
        Q(cliente__nombre__icontains=busqueda)
        | Q(cliente__apellido__icontains=busqueda)
        | Q(cliente__ci__icontains=busqueda)
        | Q(cliente__usuario__email__icontains=busqueda)
    )


# ---------------------------------------------------------------- Queries

@strawberry.type
class ResumenProductosDaniados:
    pendientes: int
    en_garantia: int
    reparados: int
    desechados: int
    valor_en_espera: Decimal = strawberry.field(description='Costo de los pendientes y en garantía')
    valor_perdido: Decimal = strawberry.field(description='Costo de los desechados (pérdida por daños)')


@strawberry.type
class CondicionesDevolucion:
    horas_para_reportar: int
    porcentaje_reembolso: Decimal = strawberry.field(description='Del precio de los productos dañados (sin el envío)')
    dias_para_devolver: int = strawberry.field(
        description='Días desde el reporte para traer los productos (o, desde otro departamento, informar su envío)'
    )
    ciudad_tienda: str


@strawberry.type
class Query:
    # Tienda (público)
    @strawberry.field(description='Ubicación de la tienda principal (para el mapa del checkout)')
    def tienda_principal(self) -> TiendaPublica | None:
        tienda = Almacen.objects.filter(es_tienda=True, activo=True).first()
        if tienda is None:
            return None
        return TiendaPublica(nombre=tienda.nombre, ubicacion=tienda.ubicacion, latitud=tienda.latitud, longitud=tienda.longitud)

    @strawberry_django.field(description='Tarifas de envío por departamento')
    def tarifas_departamento(self, info: strawberry.Info, incluir_inactivas: bool = False) -> list[TarifaDepartamentoType]:
        qs = TarifaDepartamento.objects.all()
        if incluir_inactivas:
            if not usuario_actual(info).has_perm('ventas.view_tarifadepartamento'):
                raise PermissionDenied(MENSAJE_SIN_PERMISO)
            return qs
        return qs.filter(activo=True)

    @strawberry_django.field(description='Tramos de envío a domicilio por distancia')
    def tarifas_distancia(self, info: strawberry.Info, incluir_inactivas: bool = False) -> list[TarifaDistanciaType]:
        qs = TarifaDistancia.objects.all()
        if incluir_inactivas:
            if not usuario_actual(info).has_perm('ventas.view_tarifadistancia'):
                raise PermissionDenied(MENSAJE_SIN_PERMISO)
            return qs
        return qs.filter(activo=True)

    @strawberry_django.field(description='Terminales de buses para envíos a otros departamentos (con las flotas que llegan)')
    def terminales(
        self, info: strawberry.Info, departamento: DepartamentoEnum | None = None, incluir_inactivas: bool = False
    ) -> list[TerminalBusesType]:
        qs = TerminalBuses.objects.all()
        if incluir_inactivas:
            if not usuario_actual(info).has_perm('ventas.view_terminalbuses'):
                raise PermissionDenied(MENSAJE_SIN_PERMISO)
        else:
            qs = qs.filter(activo=True)
        if departamento:
            qs = qs.filter(departamento=departamento.value)
        return qs

    @strawberry_django.field(extensions=con_permiso('ventas.view_flota'), description='Flotas de buses (panel)')
    def flotas(self, incluir_inactivas: bool = False) -> list[FlotaType]:
        qs = Flota.objects.all()
        return qs if incluir_inactivas else qs.filter(activo=True)

    @strawberry.field(description='Calcula el costo de envío para el checkout')
    def cotizar_envio(self, envio: EnvioInput) -> CotizacionEnvio:
        datos = datos_de_input(envio)
        c = services.cotizar_envio(
            datos['tipo_entrega'], datos.get('departamento'), datos.get('ciudad'), datos.get('latitud'), datos.get('longitud'),
            datos.get('terminal_id'),
        )
        return CotizacionEnvio(tipo_entrega=c.tipo_entrega, costo=c.costo, distancia_km=c.distancia_km, dias_estimados=c.dias_estimados)

    @strawberry.field(description='Precios y disponibilidad actuales de los productos del carrito')
    def revisar_carrito(self, lineas: list[LineaCarritoInput]) -> RevisionCarrito:
        r = services.revisar_carrito([datos_de_input(linea) for linea in lineas])
        return RevisionCarrito(subtotal=r.subtotal, valido=r.valido, items=[ItemCarrito(**vars(i)) for i in r.items])

    # Cliente
    @strawberry_django.offset_paginated(OffsetPaginated[NotaVentaType], extensions=autenticado())
    def mis_pedidos(self, info: strawberry.Info, estado: EstadoVentaEnum | None = None):
        qs = NotaVenta.objects.filter(cliente=_cliente(info))
        if estado:
            qs = qs.filter(estado=estado.value)
        return qs.order_by('-fecha_venta', '-id')

    @strawberry_django.field(extensions=autenticado())
    def mi_pedido(self, info: strawberry.Info, id: strawberry.ID) -> NotaVentaType | None:
        devoluciones.expirar_vencidas()
        return NotaVenta.objects.filter(pk=id, cliente=_cliente(info)).first()

    @strawberry_django.offset_paginated(OffsetPaginated[PreventaType], extensions=autenticado())
    def mis_preventas(self, info: strawberry.Info):
        return Preventa.objects.filter(cliente=_cliente(info)).order_by('-fecha_reserva', '-id')

    @strawberry_django.field(extensions=autenticado())
    def mi_preventa(self, info: strawberry.Info, id: strawberry.ID) -> PreventaType | None:
        return Preventa.objects.filter(pk=id, cliente=_cliente(info)).first()

    # Panel
    @strawberry_django.offset_paginated(OffsetPaginated[NotaVentaType], extensions=con_permiso('ventas.view_notaventa'))
    def ventas(self, filtro: FiltroVenta | None = None):
        qs = NotaVenta.objects.all()
        if filtro is not None:
            if filtro.desde:
                qs = qs.filter(fecha_venta__date__gte=filtro.desde)
            if filtro.hasta:
                qs = qs.filter(fecha_venta__date__lte=filtro.hasta)
            if filtro.estado:
                qs = qs.filter(estado=filtro.estado.value)
            if filtro.estado_pago:
                qs = qs.filter(estado_pago=filtro.estado_pago.value)
            if filtro.metodo_pago:
                qs = qs.filter(metodo_pago=filtro.metodo_pago.value)
            if filtro.cliente_id:
                qs = qs.filter(cliente_id=filtro.cliente_id)
            if filtro.busqueda:
                qs = qs.filter(_filtro_cliente(filtro.busqueda))
        return qs.order_by('-fecha_venta', '-id')

    @strawberry_django.field(extensions=con_permiso('ventas.view_notaventa'))
    def venta(self, id: strawberry.ID) -> NotaVentaType | None:
        devoluciones.expirar_vencidas()
        return NotaVenta.objects.filter(pk=id).first()

    @strawberry_django.offset_paginated(OffsetPaginated[PreventaType], extensions=con_permiso('ventas.view_preventa'))
    def preventas(self, filtro: FiltroPreventa | None = None):
        qs = Preventa.objects.all()
        if filtro is not None:
            if filtro.desde:
                qs = qs.filter(fecha_reserva__date__gte=filtro.desde)
            if filtro.hasta:
                qs = qs.filter(fecha_reserva__date__lte=filtro.hasta)
            if filtro.estado:
                qs = qs.filter(estado=filtro.estado.value)
            if filtro.cliente_id:
                qs = qs.filter(cliente_id=filtro.cliente_id)
            if filtro.producto_id:
                qs = qs.filter(detalles__producto_id=filtro.producto_id).distinct()
        return qs.order_by('-fecha_reserva', '-id')

    @strawberry_django.field(extensions=con_permiso('ventas.view_preventa'))
    def preventa(self, id: strawberry.ID) -> PreventaType | None:
        return Preventa.objects.filter(pk=id).first()

    # Panel: devoluciones por producto dañado
    @strawberry_django.offset_paginated(
        OffsetPaginated[DevolucionType],
        extensions=con_permiso('ventas.view_devolucion'),
        description='Devoluciones; las más antiguas primero dentro de cada estado',
    )
    def devoluciones(self, estado: EstadoDevolucionEnum | None = None):
        devoluciones.expirar_vencidas()
        qs = Devolucion.objects.all()
        if estado:
            qs = qs.filter(estado=estado.value)
        return qs.order_by('creado_en', 'id')

    @strawberry.field(extensions=con_permiso('ventas.view_devolucion'), description='Devoluciones que esperan revisión')
    def cantidad_devoluciones_por_revisar(self) -> int:
        devoluciones.expirar_vencidas()
        return Devolucion.objects.filter(estado=Devolucion.Estado.SOLICITADA).count()

    # Panel: productos dañados devueltos
    @strawberry_django.offset_paginated(
        OffsetPaginated[ProductoDaniadoType],
        extensions=con_permiso('ventas.view_productodaniado'),
        description='Productos dañados devueltos; los más antiguos primero dentro de cada estado',
    )
    def productos_daniados(self, estado: EstadoProductoDaniadoEnum | None = None):
        qs = ProductoDaniado.objects.all()
        if estado:
            qs = qs.filter(estado=estado.value)
        return qs.order_by('creado_en', 'id')

    @strawberry.field(extensions=con_permiso('ventas.view_productodaniado'))
    def resumen_productos_daniados(self) -> ResumenProductosDaniados:
        return ResumenProductosDaniados(**productos_daniados.resumen())

    @strawberry.field(extensions=con_permiso('ventas.view_productodaniado'), description='Esperando que se decida su destino')
    def cantidad_productos_daniados_pendientes(self) -> int:
        return ProductoDaniado.objects.filter(estado=ProductoDaniado.Estado.PENDIENTE).count()

    @strawberry.field(description='Reglas vigentes de la devolución por daño (se muestran al cliente)')
    def condiciones_devolucion(self) -> CondicionesDevolucion:
        return CondicionesDevolucion(
            horas_para_reportar=devoluciones.horas_para_reportar(),
            porcentaje_reembolso=devoluciones.porcentaje_reembolso(),
            dias_para_devolver=devoluciones.dias_para_devolver(),
            ciudad_tienda=settings.VENTAS['CIUDAD_TIENDA'],
        )


# ---------------------------------------------------------------- Mutations

@strawberry.type
class Mutation:
    # Cliente
    @strawberry_django.mutation(
        extensions=autenticado(),
        description='Confirma el carrito: reserva el stock y crea el pedido con su entrega',
    )
    def crear_pedido(self, info: strawberry.Info, datos: PedidoInput) -> NotaVentaType:
        return services.crear_pedido(usuario_actual(info), datos_de_input(datos))

    @strawberry_django.mutation(extensions=autenticado(), description='El cliente cancela su pedido no pagado')
    def cancelar_mi_pedido(self, info: strawberry.Info, id: strawberry.ID, motivo: str = '') -> NotaVentaType:
        return services.cancelar_mi_pedido(usuario_actual(info), id, motivo)

    @strawberry_django.mutation(extensions=autenticado(), description='Reserva productos en preventa (se paga el total)')
    def crear_preventa(self, info: strawberry.Info, datos: PedidoInput) -> PreventaType:
        return services.crear_preventa(usuario_actual(info), datos_de_input(datos))

    @strawberry_django.mutation(extensions=autenticado())
    def cancelar_mi_preventa(self, info: strawberry.Info, id: strawberry.ID, motivo: str = '') -> PreventaType:
        return services.cancelar_mi_preventa(usuario_actual(info), id, motivo)

    # Panel: ventas y preventas
    @strawberry_django.mutation(
        extensions=con_permiso('ventas.change_notaventa'),
        description='Avanza el estado: CONFIRMADA → EN_PREPARACION → ENVIADA → ENTREGADA',
    )
    def cambiar_estado_venta(self, info: strawberry.Info, id: strawberry.ID, estado: EstadoVentaEnum) -> NotaVentaType:
        return services.cambiar_estado_venta(usuario_actual(info), id, estado.value)

    @strawberry_django.mutation(extensions=con_permiso('ventas.anular_venta'), description='Anula y devuelve el stock')
    def anular_venta(self, info: strawberry.Info, id: strawberry.ID, motivo: str) -> NotaVentaType:
        return services.anular_venta(usuario_actual(info), id, motivo)

    @strawberry_django.mutation(extensions=con_permiso('ventas.convertir_preventa'))
    def convertir_preventa(self, info: strawberry.Info, id: strawberry.ID) -> NotaVentaType:
        return services.convertir_preventa(usuario_actual(info), id)

    @strawberry_django.mutation(
        extensions=con_permiso('ventas.anular_venta'),
        description='Pendiente de pago → CANCELADA; pagada → REEMBOLSADA',
    )
    def anular_preventa(self, info: strawberry.Info, id: strawberry.ID, motivo: str) -> PreventaType:
        return services.anular_preventa(usuario_actual(info), id, motivo)

    # Panel: tarifas
    @strawberry_django.mutation(extensions=con_permiso('ventas.add_tarifadepartamento'))
    def crear_tarifa_departamento(self, datos: TarifaDepartamentoInput) -> TarifaDepartamentoType:
        return services.crear_tarifa_departamento(datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('ventas.change_tarifadepartamento'))
    def actualizar_tarifa_departamento(
        self, id: strawberry.ID, datos: ActualizarTarifaDepartamentoInput
    ) -> TarifaDepartamentoType:
        return services.actualizar_tarifa_departamento(id, datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('ventas.delete_tarifadepartamento'))
    def eliminar_tarifa_departamento(self, id: strawberry.ID) -> bool:
        services.eliminar_tarifa_departamento(id)
        return True

    @strawberry_django.mutation(extensions=con_permiso('ventas.add_tarifadistancia'))
    def crear_tarifa_distancia(self, datos: TarifaDistanciaInput) -> TarifaDistanciaType:
        return services.crear_tarifa_distancia(datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('ventas.change_tarifadistancia'))
    def actualizar_tarifa_distancia(self, id: strawberry.ID, datos: ActualizarTarifaDistanciaInput) -> TarifaDistanciaType:
        return services.actualizar_tarifa_distancia(id, datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('ventas.delete_tarifadistancia'))
    def eliminar_tarifa_distancia(self, id: strawberry.ID) -> bool:
        services.eliminar_tarifa_distancia(id)
        return True

    # Panel: terminales de buses y flotas
    @strawberry_django.mutation(extensions=con_permiso('ventas.add_terminalbuses'))
    def crear_terminal(self, datos: TerminalInput) -> TerminalBusesType:
        return services.crear_terminal(datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('ventas.change_terminalbuses'))
    def actualizar_terminal(self, id: strawberry.ID, datos: ActualizarTerminalInput) -> TerminalBusesType:
        return services.actualizar_terminal(id, datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('ventas.delete_terminalbuses'))
    def eliminar_terminal(self, id: strawberry.ID) -> bool:
        services.eliminar_terminal(id)
        return True

    @strawberry_django.mutation(extensions=con_permiso('ventas.add_flota'))
    def crear_flota(self, datos: FlotaInput) -> FlotaType:
        return services.crear_flota(datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('ventas.change_flota'))
    def actualizar_flota(self, id: strawberry.ID, datos: ActualizarFlotaInput) -> FlotaType:
        return services.actualizar_flota(id, datos_de_input(datos))

    @strawberry_django.mutation(extensions=con_permiso('ventas.delete_flota'))
    def eliminar_flota(self, id: strawberry.ID) -> bool:
        services.eliminar_flota(id)
        return True

    # Devoluciones por producto dañado
    @strawberry_django.mutation(
        extensions=autenticado(),
        description='El cliente reporta qué productos llegaron dañados (con foto). Desde otro departamento, '
        'sube también el QR donde quiere recibir el reembolso.',
    )
    def solicitar_devolucion(
        self, info: strawberry.Info, venta_id: strawberry.ID, motivo: str, foto: Upload,
        lineas: list[LineaDevolucionInput], qr_cobro: Upload | None = None,
    ) -> DevolucionType:
        filas = [{'detalle_id': linea.detalle_id, 'cantidad': linea.cantidad} for linea in lineas]
        return devoluciones.solicitar(usuario_actual(info), venta_id, motivo, foto, filas, qr_cobro)

    @strawberry_django.mutation(
        extensions=autenticado(),
        description='Desde otro departamento: el cliente informa con qué flota y encomienda mandó los productos',
    )
    def informar_envio_devolucion(self, info: strawberry.Info, id: strawberry.ID, guia: str) -> DevolucionType:
        return devoluciones.informar_envio(usuario_actual(info), id, guia)

    @strawberry_django.mutation(
        extensions=con_permiso('ventas.resolver_devolucion'),
        description='Los productos dañados llegaron con el daño confirmado: se reembolsa (efectivo, o QR con comprobante)',
    )
    def reembolsar_devolucion(
        self, info: strawberry.Info, id: strawberry.ID, observacion: str,
        comprobante: Upload | None = None, costo_flete: Decimal | None = None,
    ) -> DevolucionType:
        return devoluciones.reembolsar(usuario_actual(info), id, observacion, comprobante, costo_flete)

    @strawberry_django.mutation(extensions=con_permiso('ventas.resolver_devolucion'), description='El cliente verá el motivo')
    def rechazar_devolucion(self, info: strawberry.Info, id: strawberry.ID, motivo: str) -> DevolucionType:
        return devoluciones.rechazar(usuario_actual(info), id, motivo)

    # Productos dañados: destino
    @strawberry_django.mutation(extensions=con_permiso('ventas.change_productodaniado'), description='Se reclama al proveedor')
    def enviar_producto_daniado_a_garantia(
        self, info: strawberry.Info, id: strawberry.ID, proveedor_id: strawberry.ID, observacion: str = '',
    ) -> ProductoDaniadoType:
        return productos_daniados.enviar_a_garantia(usuario_actual(info), id, proveedor_id, observacion)

    @strawberry_django.mutation(
        extensions=con_permiso('ventas.change_productodaniado'),
        description='Vuelve al stock vendible del almacén elegido (con un ingreso de inventario)',
    )
    def marcar_producto_daniado_reparado(
        self, info: strawberry.Info, id: strawberry.ID, almacen_id: strawberry.ID, observacion: str = '',
    ) -> ProductoDaniadoType:
        return productos_daniados.marcar_reparado(usuario_actual(info), id, almacen_id, observacion)

    @strawberry_django.mutation(extensions=con_permiso('ventas.change_productodaniado'), description='Se da de baja (pérdida)')
    def desechar_producto_daniado(self, info: strawberry.Info, id: strawberry.ID, motivo: str) -> ProductoDaniadoType:
        return productos_daniados.desechar(usuario_actual(info), id, motivo)
