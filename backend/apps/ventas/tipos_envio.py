"""Tipos GraphQL de terminales y flotas (en su propio módulo: los usan tanto ventas como entregas)."""

import strawberry_django
from strawberry import auto

from apps.core.enums import DepartamentoEnum

from .models import Flota, TerminalBuses


@strawberry_django.type(Flota, name='Flota')
class FlotaType:
    id: auto
    nombre: auto
    telefono: auto
    activo: auto

    @strawberry_django.field(prefetch_related=['terminales'], description='Terminales donde entrega encomiendas')
    def terminales(self) -> list['TerminalBusesType']:
        return list(self.terminales.all())


@strawberry_django.type(TerminalBuses, name='TerminalBuses')
class TerminalBusesType:
    id: auto
    nombre: auto
    departamento: DepartamentoEnum
    ciudad: auto
    direccion: auto
    activo: auto

    @strawberry_django.field(prefetch_related=['flotas'], description='Flotas activas que llegan a esta terminal')
    def flotas(self) -> list[FlotaType]:
        return [f for f in self.flotas.all() if f.activo]
