from datetime import date

import strawberry
import strawberry_django
from strawberry.file_uploads import Upload
from strawberry_django.pagination import OffsetPaginated

from apps.core.enums import TipoEntregaEnum
from apps.core.graphql import con_permiso, datos_de_input, usuario_actual
from apps.core.types import UsuarioResumen, resumen_usuario

from . import services
from .models import Entrega
from .types import EntregaType, EstadoEntregaEnum


@strawberry.input
class FiltroEntrega:
    estado: EstadoEntregaEnum | None = None
    tipo_entrega: TipoEntregaEnum | None = None
    repartidor_id: strawberry.ID | None = None
    sin_repartidor: bool = False
    desde: date | None = strawberry.field(default=None, description='Fecha estimada desde')
    hasta: date | None = None


@strawberry.input
class ActualizarEntregaInput:
    fecha_estimada: date | None = strawberry.UNSET
    observacion: str | None = strawberry.UNSET
    empresa_transportadora: str | None = strawberry.UNSET
    numero_guia: str | None = strawberry.UNSET


def _filtrar(qs, f):
    if f is None:
        return qs
    if f.estado:
        qs = qs.filter(estado=f.estado.value)
    if f.tipo_entrega:
        qs = qs.filter(tipo_entrega=f.tipo_entrega.value)
    if f.repartidor_id:
        qs = qs.filter(repartidor_id=f.repartidor_id)
    if f.sin_repartidor:
        qs = qs.filter(repartidor__isnull=True)
    if f.desde:
        qs = qs.filter(fecha_estimada__gte=f.desde)
    if f.hasta:
        qs = qs.filter(fecha_estimada__lte=f.hasta)
    return qs


@strawberry.type
class Query:
    @strawberry_django.offset_paginated(
        OffsetPaginated[EntregaType],
        extensions=con_permiso('entregas.view_entrega'),
        description='Supervisores ven todas; un repartidor solo las suyas',
    )
    def entregas(self, info: strawberry.Info, filtro: FiltroEntrega | None = None):
        usuario = usuario_actual(info)
        qs = Entrega.objects.all()
        if not services.es_supervisor(usuario):
            qs = qs.filter(repartidor=usuario)
        return _filtrar(qs, filtro).order_by('fecha_estimada', 'id')

    @strawberry_django.offset_paginated(
        OffsetPaginated[EntregaType],
        extensions=con_permiso('entregas.despachar_entrega'),
        description='Entregas asignadas al repartidor de la sesión (pendientes primero)',
    )
    def mis_entregas(self, info: strawberry.Info, estado: EstadoEntregaEnum | None = None):
        qs = Entrega.objects.filter(repartidor=usuario_actual(info))
        if estado:
            qs = qs.filter(estado=estado.value)
        return qs.order_by('fecha_estimada', 'id')

    @strawberry_django.field(extensions=con_permiso('entregas.view_entrega'))
    def entrega(self, info: strawberry.Info, id: strawberry.ID) -> EntregaType | None:
        usuario = usuario_actual(info)
        qs = Entrega.objects.filter(pk=id)
        if not services.es_supervisor(usuario):
            qs = qs.filter(repartidor=usuario)
        return qs.first()

    @strawberry.field(
        extensions=con_permiso('entregas.asignar_repartidor'),
        description='Personal que puede recibir entregas (para asignar)',
    )
    def repartidores(self) -> list[UsuarioResumen]:
        return [resumen_usuario(u) for u in services.repartidores().order_by('nombre_completo')]


@strawberry.type
class Mutation:
    @strawberry_django.mutation(extensions=con_permiso('entregas.asignar_repartidor'))
    def asignar_repartidor(self, id: strawberry.ID, repartidor_id: strawberry.ID) -> EntregaType:
        return services.asignar_repartidor(id, repartidor_id)

    @strawberry_django.mutation(extensions=con_permiso('entregas.change_entrega'))
    def actualizar_entrega(self, id: strawberry.ID, datos: ActualizarEntregaInput) -> EntregaType:
        return services.actualizar_entrega(id, datos_de_input(datos))

    @strawberry_django.mutation(
        extensions=con_permiso('entregas.despachar_entrega'),
        description='Sale a reparto o se entrega a la transportadora (el pedido debe estar en preparación)',
    )
    def despachar_entrega(
        self,
        info: strawberry.Info,
        id: strawberry.ID,
        foto_paquete: Upload | None = None,
        empresa_transportadora: str = '',
        numero_guia: str = '',
        comprobante_envio: Upload | None = None,
    ) -> EntregaType:
        return services.despachar(
            usuario_actual(info), id, foto_paquete, empresa_transportadora, numero_guia, comprobante_envio
        )

    @strawberry_django.mutation(
        extensions=con_permiso('entregas.despachar_entrega', 'entregas.change_entrega'),
        description='Confirma la entrega (o el retiro en tienda). cobrarEfectivo registra el cobro en el mismo paso.',
    )
    def confirmar_entrega(
        self,
        info: strawberry.Info,
        id: strawberry.ID,
        evidencia: Upload | None = None,
        observacion: str = '',
        cobrar_efectivo: bool = False,
    ) -> EntregaType:
        return services.confirmar_entrega(usuario_actual(info), id, evidencia, observacion, cobrar_efectivo)
