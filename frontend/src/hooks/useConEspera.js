import { useEffect, useState } from 'react'

/** Devuelve `valor` recién cuando deja de cambiar durante `ms` (para buscar o cotizar mientras se escribe). */
export function useConEspera(valor, ms = 500) {
  const [actual, setActual] = useState(valor)
  useEffect(() => {
    const temporizador = setTimeout(() => setActual(valor), ms)
    return () => clearTimeout(temporizador)
  }, [valor, ms])
  return actual
}
