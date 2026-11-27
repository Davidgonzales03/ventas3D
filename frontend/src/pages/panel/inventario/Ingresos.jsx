import { gql } from '@apollo/client'

import Movimientos from '@/components/panel/Movimientos'
import { CAMPOS_MOVIMIENTO } from '@/panel/campos-movimiento'

const CONFIG = {
  clave: 'ingreso',
  titulo: 'Ingresos',
  singular: 'Ingreso',
  texto: 'Entradas de stock que no son compras: stock inicial, devoluciones, ajustes, traspasos.',
  efecto: 'sumadas al stock',
  signo: '+',
  motivos: ['Stock inicial', 'Devolución de cliente', 'Ajuste de inventario', 'Traspaso entre almacenes', 'Reposición de garantía'],
  permisos: { crear: 'inventario.add_ingreso', anular: 'inventario.anular_ingreso' },
  consulta: gql`
    query Ingresos($filtro: FiltroMovimiento, $pagination: OffsetPaginationInput) {
      ingresos(filtro: $filtro, pagination: $pagination) { totalCount results { ${CAMPOS_MOVIMIENTO} } }
      almacenes { id nombre }
    }
  `,
  extraer: (d) => d.ingresos,
  crear: gql`mutation CrearIngreso($datos: MovimientoInput!) { crearIngreso(datos: $datos) { id } }`,
  anular: gql`mutation AnularIngreso($id: ID!, $motivo: String!) { anularIngreso(id: $id, motivo: $motivo) { id estado } }`,
}

export default function Ingresos() {
  return <Movimientos config={CONFIG} />
}
