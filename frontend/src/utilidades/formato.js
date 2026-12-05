const moneda = new Intl.NumberFormat('es-BO', { style: 'currency', currency: 'BOB', minimumFractionDigits: 2 })

/** '12500.00' -> 'Bs 12.500,00' */
export function formatoBs(valor) {
  return moneda.format(Number(valor ?? 0))
}

const decimal = new Intl.NumberFormat('es-BO', { maximumFractionDigits: 1 })

/** 27.4 -> '27,4 h' */
export function formatoHoras(valor) {
  return `${decimal.format(Number(valor ?? 0))} h`
}

/** 87.5 -> '87,5 %' */
export function formatoPorcentaje(valor) {
  return `${decimal.format(Number(valor ?? 0))} %`
}
