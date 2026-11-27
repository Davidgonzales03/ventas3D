// Líneas producto + almacén + cantidad (+ precio) de ingresos, egresos y compras.

let siguienteClave = 0

/** Línea vacía para el editor (con clave estable para animar altas y bajas). */
export const lineaNueva = (almacenId = '') => ({ clave: ++siguienteClave, producto: null, almacenId, cantidad: '1', precio: '' })

/** Primer error de las líneas, o null si todas están completas. */
export function validarLineas(lineas, conPrecio = false) {
  for (const [i, l] of lineas.entries()) {
    if (!l.producto) return `Línea ${i + 1}: elige el producto.`
    if (!l.almacenId) return `Línea ${i + 1}: elige el almacén.`
    if (!(Number(l.cantidad) >= 1)) return `Línea ${i + 1}: la cantidad debe ser al menos 1.`
    if (conPrecio && !(Number(l.precio) > 0)) return `Línea ${i + 1}: indica el precio unitario.`
  }
  return null
}

/** Líneas en el formato del backend (LineaMovimientoInput / LineaCompraInput). */
export function lineasParaBackend(lineas, conPrecio = false) {
  return lineas.map((l) => ({
    productoId: l.producto.id,
    almacenId: l.almacenId,
    cantidad: Number(l.cantidad),
    ...(conPrecio && { precioUnitario: l.precio }),
  }))
}
