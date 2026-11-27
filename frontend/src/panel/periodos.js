import { fechaISO } from '@/utilidades/estados'

// Rangos rápidos del dashboard y los reportes; la agrupación del gráfico se elige según el largo del rango.
export const PERIODOS = [
  { clave: '7', texto: '7 días', dias: 7, agrupacion: 'DIA' },
  { clave: '30', texto: '30 días', dias: 30, agrupacion: 'DIA' },
  { clave: '90', texto: '90 días', dias: 90, agrupacion: 'SEMANA' },
  { clave: '365', texto: '12 meses', dias: 365, agrupacion: 'MES' },
]

/** { clave, desde, hasta, agrupacion } del período elegido, terminando hoy. */
export function calcularPeriodo(clave) {
  const periodo = PERIODOS.find((p) => p.clave === clave) ?? PERIODOS[1]
  const desde = new Date()
  desde.setDate(desde.getDate() - (periodo.dias - 1))
  return { clave: periodo.clave, desde: fechaISO(desde), hasta: fechaISO(), agrupacion: periodo.agrupacion }
}
