"""Enums GraphQL generados a partir de las opciones compartidas de Django."""

import strawberry

from . import choices

DepartamentoEnum = strawberry.enum(choices.Departamento, name='Departamento')
TipoEntregaEnum = strawberry.enum(choices.TipoEntrega, name='TipoEntrega')
MetodoPagoEnum = strawberry.enum(choices.MetodoPago, name='MetodoPago')
EstadoMovimientoEnum = strawberry.enum(choices.EstadoMovimiento, name='EstadoMovimiento')
HorarioEntregaEnum = strawberry.enum(choices.HorarioEntrega, name='HorarioEntrega')
