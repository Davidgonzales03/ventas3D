// Formato común de los gráficos del panel (dashboards y reportes).

const FORMATO_FECHA = {
  MES: { month: 'short', year: '2-digit' },
  SEMANA: { day: 'numeric', month: 'short' },
  DIA: { day: 'numeric', month: 'short' },
}

/** Texto del eje y del globo para un período: '12 nov', 'Sem. 10 nov' o 'nov 26'. */
export function etiquetaPeriodo(periodo, agrupacion) {
  const texto = new Date(`${periodo}T00:00:00`).toLocaleDateString('es-BO', FORMATO_FECHA[agrupacion])
  return agrupacion === 'SEMANA' ? `Sem. ${texto}` : texto
}

/** Números cortos para el eje vertical: 3800 -> '3,8k'. */
export function compacto(valor) {
  return valor >= 1000 ? `${(valor / 1000).toLocaleString('es-BO', { maximumFractionDigits: 1 })}k` : String(valor)
}

// Ejes y grilla recesivos sobre el fondo oscuro del panel
export const TEXTO_EJE = { fill: '#71717a', fontSize: 11 }
export const COLOR_GRILLA = 'rgba(255,255,255,0.06)'
