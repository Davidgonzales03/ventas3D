import { gql } from '@apollo/client'

import Movimientos from '@/components/panel/Movimientos'
import { CAMPOS_MOVIMIENTO } from '@/panel/campos-movimiento'

const CONFIG = {
  clave: 'egreso',
  titulo: 'Egresos',
  singular: 'Egreso',
  texto: 'Salidas de stock que no son ventas: productos dañados, uso interno, ajustes, traspasos.',
  efecto: 'descontadas del stock',
  signo: '−',
  motivos: ['Producto dañado', 'Ajuste de inventario', 'Uso interno', 'Traspaso entre almacenes', 'Envío a garantía'],
  permisos: { crear: 'inventario.add_egreso', anular: 'inventario.anular_egreso' },
  consulta: gql`
    query Egresos($filtro: FiltroMovimiento, $pagination: OffsetPaginationInput) {
      egresos(filtro: $filtro, pagination: $pagination) { totalCount results { ${CAMPOS_MOVIMIENTO} } }
      almacenes { id nombre }
    }
  `,
  extraer: (d) => d.egresos,
  crear: gql`mutation CrearEgreso($datos: MovimientoInput!) { crearEgreso(datos: $datos) { id } }`,
  anular: gql`mutation AnularEgreso($id: ID!, $motivo: String!) { anularEgreso(id: $id, motivo: $motivo) { id estado } }`,
}

export default function Egresos() {
  return <Movimientos config={CONFIG} />
}
