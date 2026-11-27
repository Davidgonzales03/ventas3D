const moneda = new Intl.NumberFormat('es-BO', { style: 'currency', currency: 'BOB', minimumFractionDigits: 2 })

/** '12500.00' -> 'Bs 12.500,00' */
export function formatoBs(valor) {
  return moneda.format(Number(valor ?? 0))
}
