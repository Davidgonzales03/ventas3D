// Exportar tablas a CSV que Excel en español abre bien: separador ";", coma decimal y BOM UTF-8 (tildes).

function celda(valor) {
  if (valor === null || valor === undefined) return ''
  const texto = typeof valor === 'number' ? String(valor).replace('.', ',') : String(valor)
  return /[";\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto
}

/** Texto del CSV, sin el BOM. columnas: [{ titulo, csv: (fila) => valor }] */
export function textoCSV(columnas, filas) {
  const lineas = [columnas.map((c) => celda(c.titulo)).join(';'), ...filas.map((f) => columnas.map((c) => celda(c.csv(f))).join(';'))]
  return lineas.join('\r\n')
}

/** Descarga el CSV en el navegador. */
export function descargarCSV(nombreArchivo, columnas, filas) {
  const blob = new Blob([`﻿${textoCSV(columnas, filas)}`], { type: 'text/csv;charset=utf-8' })
  const enlace = document.createElement('a')
  enlace.href = URL.createObjectURL(blob)
  enlace.download = `${nombreArchivo}.csv`
  enlace.click()
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000)
}
