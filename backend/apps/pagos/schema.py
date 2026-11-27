from datetime import date

import strawberry
import strawberry_django
from strawberry.file_uploads import Upload
from strawberry_django.pagination import OffsetPaginated

from apps.core.enums import MetodoPagoEnum
from apps.core.graphql import autenticado, con_permiso, datos_de_input, usuario_actual
from apps.ventas.schema import PedidoInput

from . import libelula, services
from .models import IntentoCompra, Pago
from .types import DeudaLibelulaType, EstadoPagoEnum, IntentoCompraType, PagoType


@strawberry.input
class FiltroPago:
    estado: EstadoPagoEnum | None = None
    metodo: MetodoPagoEnum | None = None
    desde: date | None = None
    hasta: date | None = None
    venta_id: strawberry.ID | None = None
    preventa_id: strawberry.ID | None = None


@strawberry.type
class Query:
    @strawberry_django.offset_paginated(
        OffsetPaginated[PagoType],
        extensions=con_permiso('pagos.view_pago'),
        description='Pagos; por defecto los más antiguos en revisión primero',
    )
    def pagos(self, filtro: FiltroPago | None = None):
        qs = Pago.objects.all()
        if filtro is not None:
            if filtro.estado:
                qs = qs.filter(estado=filtro.estado.value)
            if filtro.metodo:
                qs = qs.filter(metodo=filtro.metodo.value)
            if filtro.desde:
                qs = qs.filter(fecha_pago__date__gte=filtro.desde)
            if filtro.hasta:
                qs = qs.filter(fecha_pago__date__lte=filtro.hasta)
            if filtro.venta_id:
                qs = qs.filter(venta_id=filtro.venta_id)
            if filtro.preventa_id:
                qs = qs.filter(preventa_id=filtro.preventa_id)
        if filtro is not None and filtro.estado == Pago.Estado.PENDIENTE:
            return qs.order_by('fecha_pago', 'id')  # cola de revisión: primero el que más espera
        return qs.order_by('-fecha_pago', '-id')

    @strawberry_django.field(extensions=con_permiso('pagos.view_pago'))
    def pago(self, id: strawberry.ID) -> PagoType | None:
        return Pago.objects.filter(pk=id).first()

    @strawberry_django.field(
        extensions=con_permiso('pagos.view_pago'), description='Compras pagadas en línea que no se pudieron registrar: devolver el dinero',
    )
    def compras_por_devolver(self) -> list[IntentoCompraType]:
        return IntentoCompra.objects.filter(estado=IntentoCompra.Estado.PAGADO_SIN_PEDIDO).select_related('cliente')

    @strawberry_django.field(extensions=autenticado(), description='Compra por QR del cliente (esperando el pago o ya pagada)')
    def mi_compra(self, info: strawberry.Info, id: strawberry.ID) -> IntentoCompraType:
        return libelula.mi_compra(usuario_actual(info), id)

    @strawberry.field(description='Si el cobro en línea con Libélula (QR del banco) está disponible')
    def libelula_disponible(self) -> bool:
        return libelula.configurada()

    @strawberry_django.field(extensions=con_permiso('pagos.view_pago'), description='Comprobantes esperando revisión')
    def cantidad_pagos_en_revision(self) -> int:
        return Pago.objects.filter(estado=Pago.Estado.PENDIENTE).count()


@strawberry.type
class Mutation:
    @strawberry_django.mutation(
        extensions=autenticado(),
        description='Prepara el cobro por QR de un carrito o reserva. El pedido se crea recién cuando se paga.',
    )
    def iniciar_compra(self, info: strawberry.Info, datos: PedidoInput, preventa: bool = False) -> IntentoCompraType:
        return libelula.iniciar_compra(usuario_actual(info), datos_de_input(datos), preventa)

    @strawberry_django.mutation(extensions=autenticado(), description='Pregunta a Libélula si la compra ya se pagó')
    def verificar_compra(self, info: strawberry.Info, id: strawberry.ID) -> IntentoCompraType:
        return libelula.verificar_compra_del_cliente(usuario_actual(info), id)

    @strawberry_django.mutation(
        extensions=autenticado(),
        description='Genera (o devuelve el vigente) el cobro en Libélula del pedido o preventa: QR del banco y pasarela',
    )
    def iniciar_pago_libelula(
        self, info: strawberry.Info, venta_id: strawberry.ID | None = None, preventa_id: strawberry.ID | None = None
    ) -> DeudaLibelulaType:
        return libelula.iniciar_pago(usuario_actual(info), venta_id, preventa_id)

    @strawberry_django.mutation(
        extensions=autenticado(),
        description='Pregunta a Libélula si el cliente ya pagó (la página lo consulta mientras muestra el QR)',
    )
    def verificar_pago_libelula(
        self, info: strawberry.Info, venta_id: strawberry.ID | None = None, preventa_id: strawberry.ID | None = None
    ) -> DeudaLibelulaType | None:
        return libelula.verificar_del_cliente(usuario_actual(info), venta_id, preventa_id)

    @strawberry_django.mutation(
        extensions=autenticado(),
        description='El cliente sube el comprobante del pago por QR de su pedido o preventa',
    )
    def enviar_comprobante_pago(
        self,
        info: strawberry.Info,
        comprobante: Upload,
        venta_id: strawberry.ID | None = None,
        preventa_id: strawberry.ID | None = None,
        referencia_bancaria: str = '',
    ) -> PagoType:
        return services.enviar_comprobante(usuario_actual(info), comprobante, venta_id, preventa_id, referencia_bancaria)

    @strawberry_django.mutation(
        extensions=con_permiso('pagos.verificar_pago'),
        description='Aprueba el comprobante: el pedido queda pagado/confirmado o la preventa confirmada',
    )
    def verificar_pago(self, info: strawberry.Info, id: strawberry.ID) -> PagoType:
        return services.verificar_pago(usuario_actual(info), id)

    @strawberry_django.mutation(
        extensions=con_permiso('pagos.verificar_pago'),
        description='Rechaza el comprobante; el cliente puede enviar otro',
    )
    def rechazar_pago(self, info: strawberry.Info, id: strawberry.ID, motivo: str) -> PagoType:
        return services.rechazar_pago(usuario_actual(info), id, motivo)

    @strawberry_django.mutation(
        extensions=con_permiso('pagos.add_pago'),
        description='Registra el cobro en efectivo (al retirar en tienda o contra entrega)',
    )
    def registrar_pago_efectivo(
        self,
        info: strawberry.Info,
        venta_id: strawberry.ID | None = None,
        preventa_id: strawberry.ID | None = None,
        observacion: str = '',
    ) -> PagoType:
        return services.registrar_pago_efectivo(usuario_actual(info), venta_id, preventa_id, observacion)
