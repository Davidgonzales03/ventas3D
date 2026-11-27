import { useSearchParams } from 'react-router'

/**
 * Filtros de un listado guardados en la URL (?estado=…&pagina=2): sobreviven a recargar la página,
 * se pueden compartir y permiten enlazar desde el dashboard a un listado ya filtrado.
 * Cambiar cualquier filtro vuelve a la página 1.
 */
export function useFiltrosURL(iniciales = {}) {
  const [parametros, setParametros] = useSearchParams()
  const filtros = { ...iniciales, pagina: '1' }
  for (const [clave, valor] of parametros) filtros[clave] = valor

  function cambiar(cambios) {
    setParametros((actuales) => {
      const nuevos = new URLSearchParams(actuales)
      if (!('pagina' in cambios)) nuevos.delete('pagina')
      for (const [clave, valor] of Object.entries(cambios)) {
        if (valor === '' || valor === null || valor === undefined || (clave === 'pagina' && Number(valor) === 1)) nuevos.delete(clave)
        else nuevos.set(clave, valor)
      }
      return nuevos
    }, { replace: true })
  }

  return [filtros, cambiar, Number(filtros.pagina) || 1]
}

/** Quita los filtros vacíos y la página (lo que se manda al backend como `filtro`). */
export function filtroParaBackend(filtros, claves) {
  return Object.fromEntries(claves.filter((c) => filtros[c] !== undefined && filtros[c] !== '').map((c) => [c, filtros[c]]))
}

export const POR_PAGINA = 20
