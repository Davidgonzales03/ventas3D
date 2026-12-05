import { useQuery } from '@apollo/client/react'
import { useState } from 'react'

import { calcularPeriodo } from '@/panel/periodos'

/**
 * Período elegido (7 / 30 / 90 días / 12 meses) + la consulta del dashboard, que se refresca cada minuto.
 * Al cambiar de período se mantienen los datos anteriores (atenuados) hasta que llegan los nuevos.
 * `agrupar`: la consulta recibe también `$agrupacion` (día, semana o mes según el largo del período).
 */
export function useDashboard(consulta, { agrupar = false } = {}) {
  const [periodo, setPeriodo] = useState(() => calcularPeriodo('30'))
  const { data, previousData, loading } = useQuery(consulta, {
    variables: { desde: periodo.desde, hasta: periodo.hasta, ...(agrupar ? { agrupacion: periodo.agrupacion } : {}) },
    fetchPolicy: 'cache-and-network',
    pollInterval: 60000,
  })
  return {
    periodo,
    cambiarPeriodo: (clave) => setPeriodo(calcularPeriodo(clave)),
    datos: data ?? previousData,
    actualizando: loading && !data,
  }
}
