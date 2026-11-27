"""Schema GraphQL raíz: une las Query y Mutation de cada módulo."""

import strawberry
from django.core.exceptions import PermissionDenied
from strawberry_django.optimizer import DjangoOptimizerExtension

from apps.catalogo.schema import Mutation as CatalogoMutation
from apps.catalogo.schema import Query as CatalogoQuery
from apps.compras.schema import Mutation as ComprasMutation
from apps.compras.schema import Query as ComprasQuery
from apps.core.errors import ErrorNegocio
from apps.entregas.schema import Mutation as EntregasMutation
from apps.entregas.schema import Query as EntregasQuery
from apps.inventario.schema import Mutation as InventarioMutation
from apps.inventario.schema import Query as InventarioQuery
from apps.pagos.schema import Mutation as PagosMutation
from apps.pagos.schema import Query as PagosQuery
from apps.reportes.schema import Query as ReportesQuery
from apps.roles.schema import Mutation as RolesMutation
from apps.roles.schema import Query as RolesQuery
from apps.usuarios.schema import Mutation as UsuariosMutation
from apps.usuarios.schema import Query as UsuariosQuery
from apps.ventas.schema import Mutation as VentasMutation
from apps.ventas.schema import Query as VentasQuery

# Rechazos esperados (reglas de negocio y permisos): se responden al cliente pero no son fallas del servidor
ERRORES_ESPERADOS = (ErrorNegocio, PermissionDenied)


@strawberry.type
class Query(
    UsuariosQuery, RolesQuery, CatalogoQuery, InventarioQuery, ComprasQuery,
    VentasQuery, PagosQuery, EntregasQuery, ReportesQuery,
):
    pass


@strawberry.type
class Mutation(
    UsuariosMutation, RolesMutation, CatalogoMutation, InventarioMutation, ComprasMutation,
    VentasMutation, PagosMutation, EntregasMutation,
):
    pass


class Schema(strawberry.Schema):
    def process_errors(self, errors, execution_context=None):
        """Solo se registran en el log los errores inesperados."""
        inesperados = [e for e in errors if not isinstance(e.original_error, ERRORES_ESPERADOS)]
        super().process_errors(inesperados, execution_context)


schema = Schema(query=Query, mutation=Mutation, extensions=[DjangoOptimizerExtension])
